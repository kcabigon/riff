import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { NotificationType } from "@prisma/client";
import { hasAdminAccess } from "@/lib/admin-access";
import { getBaseUrl } from "@/lib/env";
import { friendOfWhere } from "@/lib/friends";
import { logFailure } from "@/lib/log-failure";
import { fullNameOf } from "@/lib/names";
import {
  buildDormantCheckInEmail,
  buildDraftNudgeEmail,
  buildNewUserStalledEmail,
  deliverIdempotent,
  type OutgoingEmail,
  type ReadingListPiece,
} from "@/lib/resend";
import { fetchUserActivityMaps, latestActivityFor } from "@/lib/user-activity";

// Automated lifecycle & dormant-user emails.
//
// Riff's other daily reminder jobs (engagement-reminders, reading-reminders)
// only fire when a user is inside an active or recently-revealed riff. That
// leaves new signups who haven't joined a club, solo writers with unfinished
// drafts, and quiet users with 0–few friends completely dark.
//
// Three personal, reply-friendly founder notes cover those gaps without
// spamming anyone:
//   1. New user stalled (Day 4–14 after signup, 0 pieces, 0 clubs, 0 riffs) —
//      max 1 per user ever.
//   2. Unfinished standalone draft (quiet 7+ days, draft >= 20 words updated
//      within the last 60 days, not attached to an active riff) — max 1 per draft.
//   3. Dormant check-in (quiet 21+ days, no active riff) — adapts to unread
//      friend pieces, an unfinished draft, or a solo writing prompt. Max 2
//      consecutive check-ins (30 days apart), then auto-stops unless they return.
//
// Rollout safety:
//   - OFF by default unless LIFECYCLE_EMAILS_ENABLED === "true" (dryRun=1 can
//     still inspect the plan before flipping the switch).
//   - Optional LIFECYCLE_EMAILS_START (ISO date) limits sends to users created
//     or active on/after that date so historical accounts aren't swept on day 1.
//   - LIFECYCLE_EMAILS_MAX_PER_RUN (default 10, max 50) caps each daily run
//     (prioritizing most recently active users first) so a backlog trickles out
//     gently instead of blasting everyone at once.
//   - Every send carries a deterministic per-recipient Resend idempotencyKey
//     (`lifecycle/<sha256>`) so retries or crashes before DB logging never
//     double-send.
//
// Send logs reuse three unused legacy NotificationType values with isRead: true
// so they never appear in the in-app bell and require zero schema migrations
// (same pattern as engagement-reminders and reading-reminders).

const DAY_MS = 24 * 60 * 60 * 1000;

export const NEW_USER_STALLED_MIN_DAYS = 4;
// Cap at 14 days so older pre-existing accounts never get a "saw you just
// joined" email — they fall through to dormant check-ins instead.
export const NEW_USER_STALLED_MAX_DAYS = 14;
export const DRAFT_NUDGE_MIN_QUIET_DAYS = 7;
export const DRAFT_NUDGE_MAX_AGE_DAYS = 60;
export const DRAFT_MIN_WORDS = 20;
export const DORMANT_MIN_QUIET_DAYS = 21;
export const DORMANT_GAP_DAYS = 30;
export const DORMANT_MAX_NUDGES = 2;
export const GLOBAL_EMAIL_COOLDOWN_DAYS = 7;
export const DEFAULT_MAX_PER_RUN = 10;
const HARD_MAX_PER_RUN = 50;

export const NEW_USER_STALLED_LOG = NotificationType.NEW_PROMPT;
export const DRAFT_NUDGE_LOG = NotificationType.PIECE_SUBMITTED;
export const DORMANT_CHECKIN_LOG = NotificationType.CIRCLE_INVITATION;

export function isLifecycleEnabled(): boolean {
  return process.env.LIFECYCLE_EMAILS_ENABLED === "true";
}

export function getLifecycleStartDate(): Date | null {
  const raw = process.env.LIFECYCLE_EMAILS_START?.trim();
  if (!raw) return null;
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function getLifecycleMaxPerRun(): number {
  const raw = Number(process.env.LIFECYCLE_EMAILS_MAX_PER_RUN);
  if (!Number.isFinite(raw) || raw < 1) return DEFAULT_MAX_PER_RUN;
  return Math.min(Math.floor(raw), HARD_MAX_PER_RUN);
}

export function isTeamOrTestEmail(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return true;
  if (hasAdminAccess(normalized)) return true;
  const at = normalized.indexOf("@");
  if (at <= 0) return true;
  const local = normalized.slice(0, at);
  const domain = normalized.slice(at + 1);
  // Exclude plus-tag test aliases of team accounts (e.g. founder+1@...)
  const plus = local.indexOf("+");
  if (plus > 0 && hasAdminAccess(`${local.slice(0, plus)}@${domain}`)) {
    return true;
  }
  // Exclude standard synthetic/test domains
  if (
    domain === "example.com" ||
    domain === "example.org" ||
    domain === "example.net" ||
    domain === "localhost" ||
    domain.endsWith(".test") ||
    domain.endsWith(".example") ||
    domain.endsWith(".invalid") ||
    domain.endsWith(".localhost")
  ) {
    return true;
  }
  return false;
}

function lifecycleIdempotencyKey(parts: unknown[]): string {
  return (
    "lifecycle/" +
    createHash("sha256").update(JSON.stringify(parts)).digest("hex")
  );
}

const STARTER_PROMPTS = [
  "What's a song that instantly drops you back into another time in your life?",
  "Write about a small moment from the last few months you don't want to forget.",
  "What's something you changed your mind about in the last few years?",
  "Tell the story of a trip, meal, or night that went completely off script.",
] as const;

function pickPrompt(userId: string, offset = 0): string {
  let hash = offset;
  for (let i = 0; i < userId.length; i++) {
    hash = (hash * 31 + userId.charCodeAt(i)) >>> 0;
  }
  return STARTER_PROMPTS[hash % STARTER_PROMPTS.length];
}

export interface LifecycleCandidate {
  id: string;
  email: string;
  firstName: string | null;
  createdAt: Date;
  lastActiveAt: Date;
  pieceCount: number;
  clubCount: number;
  riffParticipationCount: number;
  hasActiveRiff: boolean;
  // Most recent standalone unfinished draft (>= DRAFT_MIN_WORDS) not in an
  // active riff, if any.
  latestStandaloneDraft: {
    id: string;
    title: string | null;
    wordCount: number;
    updatedAt: Date;
  } | null;
  // Timestamps of prior lifecycle & reminder notifications.
  lastRecentNotificationAt: Date | null;
  hasReceivedNewUserStalled: boolean;
  nudgedDraftIds: Set<string>;
  // All prior dormant check-in timestamps for this user, newest first.
  dormantCheckInDates: Date[];
}

export type LifecycleDecision =
  | { kind: "new_user_stalled" }
  | {
      kind: "draft_nudge";
      draft: NonNullable<LifecycleCandidate["latestStandaloneDraft"]>;
    }
  | { kind: "dormant_checkin"; nudgeNumber: 1 | 2 }
  | { kind: "skip"; reason: string };

// Pure decision function so every rule and cooldown can be unit-tested cleanly.
export function decideLifecycleAction(
  user: LifecycleCandidate,
  now: Date,
  startDate: Date | null = null
): LifecycleDecision {
  // Optional rollout cutoff: skip historical backlog accounts that were neither
  // created nor active on/after LIFECYCLE_EMAILS_START.
  if (
    startDate &&
    user.createdAt.getTime() < startDate.getTime() &&
    user.lastActiveAt.getTime() < startDate.getTime()
  ) {
    return { kind: "skip", reason: "before lifecycle start date" };
  }

  const daysSinceJoin = (now.getTime() - user.createdAt.getTime()) / DAY_MS;
  const daysQuiet = (now.getTime() - user.lastActiveAt.getTime()) / DAY_MS;

  // Never stack on top of any other recent notification/reminder.
  if (user.lastRecentNotificationAt) {
    const daysSinceNotif =
      (now.getTime() - user.lastRecentNotificationAt.getTime()) / DAY_MS;
    if (daysSinceNotif < GLOBAL_EMAIL_COOLDOWN_DAYS) {
      return { kind: "skip", reason: "recent notification cooldown" };
    }
  }

  // 1. New signup who stalled before writing or joining anything.
  if (
    !user.hasReceivedNewUserStalled &&
    daysSinceJoin >= NEW_USER_STALLED_MIN_DAYS &&
    daysSinceJoin <= NEW_USER_STALLED_MAX_DAYS &&
    daysQuiet >= NEW_USER_STALLED_MIN_DAYS &&
    user.pieceCount === 0 &&
    user.clubCount === 0 &&
    user.riffParticipationCount === 0
  ) {
    return { kind: "new_user_stalled" };
  }

  // 2. Unfinished standalone draft nudge (one-time per draft).
  if (
    daysQuiet >= DRAFT_NUDGE_MIN_QUIET_DAYS &&
    user.latestStandaloneDraft &&
    user.latestStandaloneDraft.wordCount >= DRAFT_MIN_WORDS &&
    !user.nudgedDraftIds.has(user.latestStandaloneDraft.id)
  ) {
    const draftAgeDays =
      (now.getTime() - user.latestStandaloneDraft.updatedAt.getTime()) / DAY_MS;
    if (
      draftAgeDays >= DRAFT_NUDGE_MIN_QUIET_DAYS &&
      draftAgeDays <= DRAFT_NUDGE_MAX_AGE_DAYS
    ) {
      return { kind: "draft_nudge", draft: user.latestStandaloneDraft };
    }
  }

  // 3. Dormant user check-in (quiet 21+ days, not already in an active riff).
  if (
    daysSinceJoin >= DORMANT_MIN_QUIET_DAYS &&
    daysQuiet >= DORMANT_MIN_QUIET_DAYS &&
    !user.hasActiveRiff
  ) {
    // Only count dormant check-ins sent since their last activity — if they
    // returned and went quiet again months later, the 2-nudge cap resets.
    const nudgesThisStretch = user.dormantCheckInDates.filter(
      (d) => d.getTime() > user.lastActiveAt.getTime()
    );
    if (nudgesThisStretch.length >= DORMANT_MAX_NUDGES) {
      return { kind: "skip", reason: "dormant nudge cap reached" };
    }
    const mostRecentDormant = nudgesThisStretch[0] ?? null;
    if (mostRecentDormant) {
      const daysSinceLastDormant =
        (now.getTime() - mostRecentDormant.getTime()) / DAY_MS;
      if (daysSinceLastDormant < DORMANT_GAP_DAYS) {
        return { kind: "skip", reason: "dormant 30d gap" };
      }
    }
    return {
      kind: "dormant_checkin",
      nudgeNumber: nudgesThisStretch.length === 0 ? 1 : 2,
    };
  }

  return { kind: "skip", reason: "active or ineligible" };
}

async function fetchUnreadFriendPieces(
  userId: string,
  lastActiveAt: Date
): Promise<ReadingListPiece[]> {
  const pieces = await prisma.piece.findMany({
    where: {
      authorId: { not: userId },
      pieceReads: { none: { userId } },
      OR: [
        {
          // Standalone pieces published by friends since the user was last active
          // (PieceRead is riff-scoped, so publishedAt > lastActiveAt keeps standalone
          // recommendations genuinely new to this reader).
          publishedAt: { gt: lastActiveAt },
          author: friendOfWhere(userId),
          NOT: { visibility: { visibility: "PRIVATE" } },
        },
        {
          // Revealed/completed riff pieces in clubs or riffs this user is in,
          // revealed/updated since they were last active so "since you were
          // last on" stays accurate.
          riffs: {
            some: {
              submittedAt: { not: null },
              riff: {
                status: { in: ["REVEALED", "COMPLETED"] },
                updatedAt: { gt: lastActiveAt },
                OR: [
                  { club: { members: { some: { userId } } } },
                  { participants: { some: { userId } } },
                ],
              },
            },
          },
        },
      ],
    },
    orderBy: { updatedAt: "desc" },
    take: 3,
    select: {
      title: true,
      readLengthMin: true,
      author: { select: { name: true, firstName: true, username: true } },
    },
  });

  return pieces.map((p) => ({
    title: p.title,
    authorName: fullNameOf(p.author),
    readLengthMin: p.readLengthMin,
  }));
}

export interface LifecycleRunResult {
  enabled: boolean;
  dryRun: boolean;
  usersEvaluated: number;
  sent: number;
  capped: number;
  byKind: {
    newUserStalled: number;
    draftNudge: number;
    dormantUnread: number;
    dormantDraft: number;
    dormantSolo: number;
  };
  // Dry-run only: `kind | details`, no email addresses or private text.
  plan?: string[];
}

// `dryRun` defaults to true, matching runClubCadence, runEngagementReminders,
// and runReadingReminders. Scheduled runs pass `dryRun: false` explicitly, and
// live sends only happen when LIFECYCLE_EMAILS_ENABLED === "true".
export async function runLifecycleEmails({
  dryRun = true,
  now = new Date(),
}: { dryRun?: boolean; now?: Date } = {}): Promise<LifecycleRunResult> {
  const enabled = isLifecycleEnabled();
  const result: LifecycleRunResult = {
    enabled,
    dryRun,
    usersEvaluated: 0,
    sent: 0,
    capped: 0,
    byKind: {
      newUserStalled: 0,
      draftNudge: 0,
      dormantUnread: 0,
      dormantDraft: 0,
      dormantSolo: 0,
    },
    ...(dryRun && { plan: [] }),
  };

  // Explicit off-switch: live runs do nothing until LIFECYCLE_EMAILS_ENABLED=true
  // is deliberately set in Vercel. Dry runs still evaluate so the plan can be
  // inspected before enabling.
  if (!dryRun && !enabled) {
    return result;
  }

  const startDate = getLifecycleStartDate();
  const maxPerRun = getLifecycleMaxPerRun();
  const cooldownCutoff = new Date(
    now.getTime() - GLOBAL_EMAIL_COOLDOWN_DAYS * DAY_MS
  );

  const [
    users,
    activityMaps,
    standaloneDrafts,
    activeClubRiffs,
    activeOpenRiffParticipants,
    lifecycleLogs,
    recentNotifications,
  ] = await Promise.all([
    prisma.user.findMany({
      where: {
        onboardingCompleted: true,
        emailMarketing: true,
      },
      select: {
        id: true,
        email: true,
        firstName: true,
        name: true,
        createdAt: true,
        emailVerified: true,
        _count: {
          select: {
            pieces: true,
            clubMemberships: true,
            riffParticipations: true,
          },
        },
      },
    }),
    fetchUserActivityMaps(),
    prisma.piece.findMany({
      where: {
        publishedAt: null,
        wordCount: { gte: DRAFT_MIN_WORDS },
        riffs: { none: { riff: { status: "ACTIVE" } } },
        // Exclude pieces already submitted to a revealed/completed riff
        NOT: { riffs: { some: { submittedAt: { not: null } } } },
      },
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        authorId: true,
        title: true,
        wordCount: true,
        updatedAt: true,
      },
    }),
    prisma.clubMember.findMany({
      where: {
        club: {
          isArchived: false,
          riffs: { some: { status: "ACTIVE" } },
        },
      },
      select: { userId: true },
      distinct: ["userId"],
    }),
    prisma.riffParticipant.findMany({
      where: { riff: { status: "ACTIVE" } },
      select: { userId: true },
      distinct: ["userId"],
    }),
    prisma.notification.findMany({
      where: {
        type: {
          in: [NEW_USER_STALLED_LOG, DRAFT_NUDGE_LOG, DORMANT_CHECKIN_LOG],
        },
      },
      orderBy: { createdAt: "desc" },
      select: {
        recipientId: true,
        type: true,
        pieceId: true,
        createdAt: true,
      },
    }),
    prisma.notification.groupBy({
      by: ["recipientId"],
      where: { createdAt: { gte: cooldownCutoff } },
      _max: { createdAt: true },
    }),
  ]);

  result.usersEvaluated = users.length;
  if (users.length === 0) return result;

  const usersWithActiveRiff = new Set<string>([
    ...activeClubRiffs.map((m) => m.userId),
    ...activeOpenRiffParticipants.map((p) => p.userId),
  ]);

  // First draft seen per author is their newest (ordered by updatedAt desc).
  const latestDraftByUser = new Map<
    string,
    { id: string; title: string | null; wordCount: number; updatedAt: Date }
  >();
  for (const draft of standaloneDrafts) {
    if (!latestDraftByUser.has(draft.authorId)) {
      latestDraftByUser.set(draft.authorId, {
        id: draft.id,
        title: draft.title,
        wordCount: draft.wordCount,
        updatedAt: draft.updatedAt,
      });
    }
  }

  const newUserStalledSent = new Set<string>();
  const nudgedDraftsByUser = new Map<string, Set<string>>();
  const dormantDatesByUser = new Map<string, Date[]>();

  for (const log of lifecycleLogs) {
    if (log.type === NEW_USER_STALLED_LOG) {
      newUserStalledSent.add(log.recipientId);
    } else if (log.type === DRAFT_NUDGE_LOG && log.pieceId) {
      const set = nudgedDraftsByUser.get(log.recipientId) ?? new Set<string>();
      set.add(log.pieceId);
      nudgedDraftsByUser.set(log.recipientId, set);
    } else if (log.type === DORMANT_CHECKIN_LOG) {
      const list = dormantDatesByUser.get(log.recipientId) ?? [];
      list.push(log.createdAt);
      dormantDatesByUser.set(log.recipientId, list);
    }
  }

  const recentNotifMap = new Map<string, Date | null>(
    recentNotifications.map((r) => [r.recipientId, r._max.createdAt])
  );

  // Decide for everyone first, prioritize the most recently active / newest
  // users first, and cap each run to `maxPerRun` so a historical backlog
  // trickles out gently instead of firing all on day 1.
  const eligible: Array<{
    candidate: LifecycleCandidate;
    decision: Exclude<LifecycleDecision, { kind: "skip" }>;
  }> = [];

  for (const user of users) {
    if (isTeamOrTestEmail(user.email)) continue;
    const latest = latestActivityFor(user, activityMaps);
    const lastActiveAt = latest?.at ?? user.createdAt;
    const firstName =
      user.firstName?.trim() || user.name?.trim().split(/\s+/)[0] || null;

    const candidate: LifecycleCandidate = {
      id: user.id,
      email: user.email,
      firstName,
      createdAt: user.createdAt,
      lastActiveAt,
      pieceCount: user._count.pieces,
      clubCount: user._count.clubMemberships,
      riffParticipationCount: user._count.riffParticipations,
      hasActiveRiff: usersWithActiveRiff.has(user.id),
      latestStandaloneDraft: latestDraftByUser.get(user.id) ?? null,
      lastRecentNotificationAt: recentNotifMap.get(user.id) ?? null,
      hasReceivedNewUserStalled: newUserStalledSent.has(user.id),
      nudgedDraftIds: nudgedDraftsByUser.get(user.id) ?? new Set<string>(),
      dormantCheckInDates: dormantDatesByUser.get(user.id) ?? [],
    };

    const decision = decideLifecycleAction(candidate, now, startDate);
    if (decision.kind === "skip") continue;
    eligible.push({ candidate, decision });
  }

  eligible.sort(
    (a, b) =>
      b.candidate.lastActiveAt.getTime() - a.candidate.lastActiveAt.getTime()
  );
  const selected = eligible.slice(0, maxPerRun);
  result.capped = Math.max(eligible.length - selected.length, 0);

  const baseUrl = getBaseUrl();
  const homeUrl = `${baseUrl}/home`;

  const outgoing: Array<{
    key: string;
    message: OutgoingEmail;
    log: {
      recipientId: string;
      type: NotificationType;
      pieceId?: string;
    };
    bucket: keyof LifecycleRunResult["byKind"];
    planLine: string;
  }> = [];

  for (const { candidate, decision } of selected) {
    if (decision.kind === "new_user_stalled") {
      const prompt = pickPrompt(candidate.id, 0);
      outgoing.push({
        key: lifecycleIdempotencyKey([
          baseUrl,
          "new_user_stalled",
          candidate.id,
        ]),
        message: {
          to: candidate.email,
          email: buildNewUserStalledEmail({
            firstName: candidate.firstName,
            homeUrl,
            prompt,
          }),
        },
        log: { recipientId: candidate.id, type: NEW_USER_STALLED_LOG },
        bucket: "newUserStalled",
        planLine: `new_user_stalled | joined ${Math.floor((now.getTime() - candidate.createdAt.getTime()) / DAY_MS)}d ago`,
      });
    } else if (decision.kind === "draft_nudge") {
      outgoing.push({
        key: lifecycleIdempotencyKey([
          baseUrl,
          "draft_nudge",
          candidate.id,
          decision.draft.id,
        ]),
        message: {
          to: candidate.email,
          email: buildDraftNudgeEmail({
            firstName: candidate.firstName,
            draftTitle: decision.draft.title,
            wordCount: decision.draft.wordCount,
            draftUrl: `${baseUrl}/write/${decision.draft.id}`,
          }),
        },
        log: {
          recipientId: candidate.id,
          type: DRAFT_NUDGE_LOG,
          pieceId: decision.draft.id,
        },
        bucket: "draftNudge",
        planLine: `draft_nudge | ${decision.draft.wordCount} words`,
      });
    } else if (decision.kind === "dormant_checkin") {
      const unreadPieces = await fetchUnreadFriendPieces(
        candidate.id,
        candidate.lastActiveAt
      );
      const draft = candidate.latestStandaloneDraft
        ? {
            title: candidate.latestStandaloneDraft.title,
            wordCount: candidate.latestStandaloneDraft.wordCount,
            url: `${baseUrl}/write/${candidate.latestStandaloneDraft.id}`,
          }
        : null;
      const bucket: keyof LifecycleRunResult["byKind"] =
        unreadPieces.length > 0
          ? "dormantUnread"
          : draft
            ? "dormantDraft"
            : "dormantSolo";
      const prompt = pickPrompt(candidate.id, decision.nudgeNumber);

      outgoing.push({
        key: lifecycleIdempotencyKey([
          baseUrl,
          "dormant_checkin",
          candidate.id,
          candidate.lastActiveAt.toISOString(),
          decision.nudgeNumber,
        ]),
        message: {
          to: candidate.email,
          email: buildDormantCheckInEmail({
            firstName: candidate.firstName,
            nudgeNumber: decision.nudgeNumber,
            homeUrl,
            unreadPieces,
            draft,
            prompt,
          }),
        },
        log: { recipientId: candidate.id, type: DORMANT_CHECKIN_LOG },
        bucket,
        planLine: `${bucket} | nudge ${decision.nudgeNumber}/${DORMANT_MAX_NUDGES} | quiet ${Math.floor((now.getTime() - candidate.lastActiveAt.getTime()) / DAY_MS)}d`,
      });
    }
  }

  if (dryRun) {
    for (const item of outgoing) {
      result.byKind[item.bucket]++;
      result.sent++;
      result.plan?.push(item.planLine);
    }
    return result;
  }

  if (outgoing.length === 0) return result;

  const delivered = await deliverIdempotent(
    outgoing.map((o) => ({ message: o.message, key: o.key })),
    "lifecycle"
  );
  const sentOut = outgoing.filter((_, i) => delivered[i]);
  for (const item of sentOut) {
    result.byKind[item.bucket]++;
    result.sent++;
  }

  if (sentOut.length > 0) {
    const rows = sentOut.map((o) => ({
      recipientId: o.log.recipientId,
      type: o.log.type,
      pieceId: o.log.pieceId ?? null,
      isRead: true,
    }));
    // Retry log persistence briefly so a transient DB hiccup after delivery
    // doesn't lose the send-log and re-mail the same users after Resend's 24h
    // idempotency window expires.
    let logged = false;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        await prisma.notification.createMany({ data: rows });
        logged = true;
        break;
      } catch (err) {
        if (attempt === 3) {
          logFailure("Lifecycle notification send-log failed", err);
        } else {
          await new Promise((resolve) => setTimeout(resolve, 250 * attempt));
        }
      }
    }
    if (!logged) {
      throw new Error("Failed to persist lifecycle send log after delivery");
    }
  }

  return result;
}
