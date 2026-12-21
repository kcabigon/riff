import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import {
  buildCommentNotificationEmail,
  deliverCommentDigests,
  type OutgoingEmail,
} from "@/lib/resend";
import { getBaseUrl } from "@/lib/env";
import { firstNameOf } from "@/lib/names";
import { isReaction } from "@/lib/reactions";

type DigestGroup = {
  recipientId: string;
  pieceId: string;
  pieceTitle: string;
  // Carried so the email can deep-link into the conversation the same way the
  // notification bell does, rather than dropping the reader at the top of the
  // piece. Null for standalone pieces that aren't attached to a riff.
  riffId: string | null;
  commentCount: number;
  // Reactions (one-tap emoji) on your piece, told apart from written comments
  reactionCount: number;
  replyCount: number;
  // First names of whoever wrote them, in order, each once.
  actorNames: string[];
  // Timestamp of the latest incoming comment/reaction/reply in this group.
  latestAt: Date | null;
};

export async function runCommentNotifications({
  dryRun = true,
  now = new Date(),
}: {
  dryRun?: boolean;
  now?: Date;
} = {}): Promise<{
  plannedEmails?: number;
  emailsSent: number;
  piecesWithComments: number;
}> {
  // End at the last scheduled run (13:00 UTC in vercel.json). A delayed
  // start or a manual retry must not move the boundary between digests.
  const until = new Date(now);
  until.setUTCHours(13, 0, 0, 0);
  if (until > now) until.setUTCDate(until.getUTCDate() - 1);
  const since = new Date(until.getTime() - 24 * 60 * 60 * 1000);

  const comments = await prisma.comment.findMany({
    where: { createdAt: { gte: since, lt: until } },
    select: {
      id: true,
      authorId: true,
      parentId: true,
      pieceId: true,
      riffId: true,
      content: true,
      createdAt: true,
      piece: {
        select: {
          id: true,
          title: true,
          authorId: true,
        },
      },
      author: { select: { firstName: true, name: true, username: true } },
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });

  // Track each user's latest own comment/reply on a piece within this exact
  // [since, until) window. If they already posted in the conversation after
  // the latest incoming comment, they saw it — no need to email them next morning.
  const latestOwnCommentByUserPiece = new Map<string, Date>();
  for (const comment of comments) {
    if (!comment.createdAt) continue;
    const key = `${comment.authorId}:${comment.pieceId}`;
    const prev = latestOwnCommentByUserPiece.get(key);
    if (!prev || comment.createdAt > prev) {
      latestOwnCommentByUserPiece.set(key, comment.createdAt);
    }
  }

  // Threads touched by a new reply, keyed by the comment each reply hangs off.
  // The UI only ever posts replies against a top-level comment, but the API
  // doesn't enforce that, so a parent here may itself be a reply.
  const threadIds = new Set(
    comments
      .filter((comment) => comment.parentId !== null)
      .map((comment) => comment.parentId as string)
  );

  // Everyone already in those threads — the starter plus every replier, over
  // the thread's whole history, not just the last 24h. One query, not one per
  // thread.
  const threadParticipants = new Map<string, Set<string>>();
  if (threadIds.size > 0) {
    const ids = [...threadIds];
    const threadComments = await prisma.comment.findMany({
      where: {
        createdAt: { lt: until },
        OR: [{ id: { in: ids } }, { parentId: { in: ids } }],
      },
      select: { id: true, parentId: true, authorId: true },
    });
    for (const comment of threadComments) {
      // A comment matched by its own id is the thread root, even when it has a
      // parent of its own. Keying off parentId first would file it under its
      // grandparent and orphan the whole thread, silently notifying no one.
      const threadId = threadIds.has(comment.id)
        ? comment.id
        : (comment.parentId as string);
      const participants =
        threadParticipants.get(threadId) ?? new Set<string>();
      participants.add(comment.authorId);
      threadParticipants.set(threadId, participants);
    }
  }

  // Keyed by recipient + piece so one person gets a single email per piece
  // covering both comments on their own writing and replies in their threads.
  const groups = new Map<string, DigestGroup>();
  const recipientIds = new Set<string>();

  const bump = (
    recipientId: string,
    comment: (typeof comments)[number],
    kind: "comment" | "reaction" | "reply"
  ) => {
    if (recipientId === comment.authorId) return;
    recipientIds.add(recipientId);
    const key = `${recipientId}:${comment.pieceId}`;
    const actorName = firstNameOf(comment.author);
    const existing = groups.get(key);
    if (existing) {
      if (kind === "comment") existing.commentCount++;
      else if (kind === "reaction") existing.reactionCount++;
      else existing.replyCount++;
      if (!existing.actorNames.includes(actorName)) {
        existing.actorNames.push(actorName);
      }
      if (
        comment.createdAt &&
        (!existing.latestAt || comment.createdAt > existing.latestAt)
      ) {
        existing.latestAt = comment.createdAt;
      }
      return;
    }
    groups.set(key, {
      recipientId,
      pieceId: comment.pieceId,
      pieceTitle: comment.piece.title || "Untitled",
      riffId: comment.riffId,
      commentCount: kind === "comment" ? 1 : 0,
      reactionCount: kind === "reaction" ? 1 : 0,
      replyCount: kind === "reply" ? 1 : 0,
      actorNames: [actorName],
      latestAt: comment.createdAt ?? null,
    });
  };

  for (const comment of comments) {
    if (comment.parentId === null) {
      // Top-level comment — the piece's author hears about it.
      bump(
        comment.piece.authorId,
        comment,
        isReaction(comment.content) ? "reaction" : "comment"
      );
    } else {
      // Reply — everyone already in the thread hears about it, which is how
      // the thread starter and earlier repliers both stay in the loop.
      const participants = threadParticipants.get(comment.parentId);
      if (!participants) continue;
      for (const participantId of participants) {
        bump(participantId, comment, "reply");
      }
    }
  }

  // Resolve emails and honour the notification preference in one pass.
  const recipients = await prisma.user.findMany({
    where: { id: { in: [...recipientIds] }, emailNotifications: true },
    select: { id: true, email: true },
  });
  const emailById = new Map(recipients.map((user) => [user.id, user.email]));

  const baseUrl = getBaseUrl();
  const outgoing: Array<{
    key: string;
    message: OutgoingEmail;
    pieceId: string;
  }> = [];

  for (const group of groups.values()) {
    const email = emailById.get(group.recipientId);
    if (!email) continue;

    // Skip if the recipient already commented/replied on this piece after the
    // latest incoming comment in the same window.
    if (group.latestAt) {
      const ownLatest = latestOwnCommentByUserPiece.get(
        `${group.recipientId}:${group.pieceId}`
      );
      if (ownLatest && ownLatest > group.latestAt) continue;
    }

    // Mirrors the bell's deep link (NotificationItem.getLink) — notify=1 opens
    // the read page with the conversation already showing.
    const params = new URLSearchParams();
    if (group.riffId) params.set("riff", group.riffId);
    params.set("notify", "1");

    // Stable per recipient, piece and digest window even if another piece
    // enters or leaves the run between attempts. Keep addresses, titles and
    // names out of the key.
    const key = createHash("sha256")
      .update(
        JSON.stringify([baseUrl, until, group.recipientId, group.pieceId])
      )
      .digest("hex");
    outgoing.push({
      key,
      message: {
        to: email,
        email: buildCommentNotificationEmail({
          pieceTitle: group.pieceTitle,
          commentCount: group.commentCount,
          reactionCount: group.reactionCount,
          replyCount: group.replyCount,
          actorNames: group.actorNames,
          pieceUrl: `${baseUrl}/read/${group.pieceId}?${params.toString()}`,
        }),
      },
      pieceId: group.pieceId,
    });
  }

  if (dryRun) {
    return {
      emailsSent: 0,
      plannedEmails: outgoing.length,
      piecesWithComments: new Set(outgoing.map((item) => item.pieceId)).size,
    };
  }

  const delivered = await deliverCommentDigests(outgoing);
  const sentOut = outgoing.filter((_, i) => delivered[i]);
  return {
    emailsSent: sentOut.length,
    piecesWithComments: new Set(sentOut.map((o) => o.pieceId)).size,
  };
}
