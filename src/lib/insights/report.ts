import type { EventKind, InsightEvent } from "./events";

const DAY = 86_400_000;

const labels: Record<EventKind, string> = {
  visit: "Visited Riff",
  sign_in_started: "Started sign-in",
  link_sent: "Requested email link",
  link_failed: "Email request failed",
  signed_in: "Signed in",
  signed_up: "Created account",
  club_started: "Opened club setup",
  club_details: "Completed club details",
  club_cadence: "Selected a cadence",
  club_created: "Created a club",
  invite_copied: "Copied invitation",
  invite_shared: "Used share sheet",
  sms_opened: "Opened text invitation",
  draft_created: "Created a draft",
  first_word: "Saved first word",
  ten_words: "Reached 10 words",
  hundred_words: "Reached 100 words",
  published: "Finished a standalone piece",
  submitted: "Submitted to a riff",
};

export interface Account {
  id: string;
  name: string | null;
  createdAt: Date;
  onboardingCompleted: boolean;
  pieces: {
    id: string;
    createdAt: Date;
    updatedAt: Date;
    wordCount: number;
    publishedAt: Date | null;
    riffs: { submittedAt: Date | null }[];
  }[];
  createdClubs: {
    id: string;
    createdAt: Date;
    members: { userId: string; joinedAt: Date }[];
  }[];
  riffParticipations: { joinedAt: Date }[];
  clubMemberships: { joinedAt: Date; clubId: string }[];
  pieceReads: { readAt: Date }[];
  comments: { createdAt: Date }[];
}

export function summarizeSignIns(events: InsightEvent[], now: number) {
  const flows = new Map<string, Map<EventKind, number>>();
  let visitors = 0;
  for (const event of events) {
    if (!event.flowId) continue;
    if (event.kind === "visit" && !event.userId) visitors++;
    const flow = flows.get(event.flowId) ?? new Map<EventKind, number>();
    if (!flow.has(event.kind)) flow.set(event.kind, event.at.getTime());
    flows.set(event.flowId, flow);
  }
  let started = 0,
    sent = 0,
    failed = 0,
    complete = 0,
    expired = 0,
    stopped = 0;
  for (const flow of flows.values()) {
    const first = flow.get("sign_in_started");
    const link = flow.get("link_sent");
    if (first === undefined && link === undefined && !flow.has("link_failed"))
      continue;
    started++;
    if (link === undefined) {
      if (flow.has("link_failed")) failed++;
      else if (first !== undefined && now - first >= DAY) stopped++;
      continue;
    }
    sent++;
    const signed = Math.min(
      flow.get("signed_up") ?? Infinity,
      flow.get("signed_in") ?? Infinity
    );
    if (signed >= link && signed < link + DAY) complete++;
    else if (now >= link + DAY) expired++;
  }
  return {
    visitors,
    started,
    sent,
    failed,
    complete,
    expired,
    stopped,
    pending: sent - complete - expired,
  };
}

function indexEvents(events: InsightEvent[]) {
  const users = new Map<string, InsightEvent[]>();
  const flows = new Map<string, InsightEvent[]>();
  const referrals = new Map<string, InsightEvent[]>();
  function add(
    index: Map<string, InsightEvent[]>,
    id: string | null,
    event: InsightEvent
  ) {
    if (!id) return;
    const group = index.get(id);
    if (group) group.push(event);
    else index.set(id, [event]);
  }
  for (const event of events) {
    add(users, event.userId, event);
    add(flows, event.flowId, event);
    add(referrals, event.referral, event);
  }
  return { users, flows, referrals };
}

function accountReport(
  user: Account,
  index: ReturnType<typeof indexEvents>,
  now: number
) {
  const own = index.users.get(user.id) ?? [];
  const signup = own.find((event) => event.kind === "signed_up");
  const link = signup?.flowId
    ? index.flows
        .get(signup.flowId)
        ?.find(
          (event) =>
            event.kind === "link_sent" &&
            event.flowId === signup.flowId &&
            event.at <= signup.at
        )
    : undefined;
  const invitation = link?.referral
    ? index.referrals
        .get(link.referral)
        ?.find(
          (event) =>
            event.referral === link.referral &&
            event.userId &&
            event.userId !== user.id &&
            event.at <= link.at &&
            ["invite_copied", "invite_shared", "sms_opened"].includes(
              event.kind
            )
        )
    : undefined;
  const history = [{ at: user.createdAt, label: "Created account" }];
  if (link) {
    history.push({ at: link.at, label: labels.link_sent });
    const began =
      link.flowId &&
      index.flows
        .get(link.flowId)
        ?.find(
          (event) =>
            event.kind === "sign_in_started" &&
            event.flowId === link.flowId &&
            event.at <= link.at
        );
    if (began) history.push({ at: began.at, label: labels.sign_in_started });
  }
  for (const event of own) {
    if (
      event.kind !== "signed_up" &&
      !(
        event.kind === "draft_created" &&
        user.pieces.some((piece) => piece.id === event.subjectId)
      ) &&
      !(
        event.kind === "club_created" &&
        user.createdClubs.some((club) => club.id === event.subjectId)
      )
    ) {
      history.push({ at: event.at, label: labels[event.kind] });
    }
  }
  let idle = false,
    finished = false,
    empty = false;
  let maxWords = 0;
  for (const piece of user.pieces) {
    history.push({ at: piece.createdAt, label: "Created a draft" });
    maxWords = Math.max(maxWords, piece.wordCount);
    const submitted = piece.riffs.some((riff) => riff.submittedAt !== null);
    if (piece.publishedAt || submitted) finished = true;
    else if (now - piece.updatedAt.getTime() >= 7 * DAY) {
      if (piece.wordCount > 0) idle = true;
      else empty = true;
    }
  }
  const visits = own
    .filter((event) => event.kind === "visit")
    .map((event) => event.at.getTime());
  const returned = (start: number, end: number) =>
    visits.some((at) => at >= start && at < end);
  let alone = false,
    noReturn = false;
  for (const club of user.createdClubs) {
    history.push({ at: club.createdAt, label: "Created a club" });
    const others = club.members.filter((member) => member.userId !== user.id);
    if (!others.length) alone = true;
    for (const member of others)
      history.push({ at: member.joinedAt, label: "Someone joined their club" });
    const created = club.createdAt.getTime();
    if (now >= created + 7 * DAY && !returned(created + DAY, now + 1))
      noReturn = true;
  }
  for (const membership of user.clubMemberships) {
    if (!user.createdClubs.some((club) => club.id === membership.clubId)) {
      history.push({ at: membership.joinedAt, label: "Joined a club" });
    }
  }
  for (const riff of user.riffParticipations)
    history.push({ at: riff.joinedAt, label: "Joined a riff" });
  for (const read of user.pieceReads)
    history.push({ at: read.readAt, label: "Last read of a riff piece" });
  for (const comment of user.comments)
    history.push({ at: comment.createdAt, label: "Commented or reacted" });

  const has = (kind: EventKind) => own.some((event) => event.kind === kind);
  const flags = {
    onboarded: user.onboardingCompleted,
    draft: user.pieces.length > 0 || has("draft_created"),
    wrote: maxWords > 0 || has("first_word"),
    ten: maxWords >= 10 || has("ten_words"),
    hundred: maxWords >= 100 || has("hundred_words"),
    finished: finished || has("published") || has("submitted"),
    idle,
    empty,
    clubStarted: has("club_started"),
    setupDropped:
      has("club_started") &&
      !has("club_created") &&
      !user.createdClubs.length &&
      own.some(
        (event) =>
          event.kind === "club_started" && now - event.at.getTime() >= DAY
      ),
    clubDetails: has("club_details"),
    clubCadence: has("club_cadence"),
    created: user.createdClubs.length > 0 || has("club_created"),
    alone,
    noReturn,
    noRepeatVisit:
      now >= user.createdAt.getTime() + 7 * DAY &&
      !returned(user.createdAt.getTime() + DAY, now + 1),
    read: user.pieceReads.length > 0,
    replied: user.comments.length > 0,
    invited: has("invite_shared") || has("invite_copied") || has("sms_opened"),
    referred: Boolean(invitation),
  };
  const retention = [1, 7, 30].map((day) => {
    const start = user.createdAt.getTime() + day * DAY;
    return {
      day,
      value: now >= start + DAY ? returned(start, start + DAY) : null,
    };
  });
  return {
    id: user.id,
    name: user.name || "Unnamed account",
    flags,
    retention,
    source: link?.source ?? "unknown",
    referrer: invitation?.userId,
    history: [
      ...new Map(
        history.map((item) => [item.at.toISOString() + item.label, item])
      ).values(),
    ].sort((a, b) => a.at.getTime() - b.at.getTime()),
  };
}

export function buildReport(
  users: Account[],
  events: InsightEvent[] | null,
  now: number
) {
  const index = indexEvents(events ?? []);
  return {
    signIns: events ? summarizeSignIns(events, now) : null,
    accounts: users.map((user) => accountReport(user, index, now)),
  };
}
export type Report = ReturnType<typeof buildReport>;
