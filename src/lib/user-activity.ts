import { prisma } from "@/lib/prisma";

// Shared user activity lookup used by both the /admin dashboard and the
// automated lifecycle email sweep so "quiet for N days" always means the
// exact same thing everywhere in Riff.

export interface UserActivityMaps {
  pieceMap: Map<string, Date | null>;
  readMap: Map<string, Date | null>;
  commentMap: Map<string, Date | null>;
  clubViewMap: Map<string, Date | null>;
  riffJoinMap: Map<string, Date | null>;
}

export interface LatestUserActivity {
  at: Date;
  kind:
    | "signed in"
    | "wrote"
    | "read"
    | "commented"
    | "visited club"
    | "joined riff";
}

export async function fetchUserActivityMaps(): Promise<UserActivityMaps> {
  const [
    lastPieceByUser,
    lastReadByUser,
    lastCommentByUser,
    lastClubViewByUser,
    lastRiffJoinByUser,
  ] = await Promise.all([
    prisma.piece.groupBy({
      by: ["authorId"],
      _max: { updatedAt: true },
    }),
    prisma.pieceRead.groupBy({
      by: ["userId"],
      _max: { readAt: true },
    }),
    prisma.comment.groupBy({
      by: ["authorId"],
      _max: { createdAt: true },
    }),
    prisma.clubMember.groupBy({
      by: ["userId"],
      _max: { lastViewedAt: true },
    }),
    prisma.riffParticipant.groupBy({
      by: ["userId"],
      _max: { joinedAt: true },
    }),
  ]);

  return {
    pieceMap: new Map(
      lastPieceByUser.map((r) => [r.authorId, r._max.updatedAt])
    ),
    readMap: new Map(lastReadByUser.map((r) => [r.userId, r._max.readAt])),
    commentMap: new Map(
      lastCommentByUser.map((r) => [r.authorId, r._max.createdAt])
    ),
    clubViewMap: new Map(
      lastClubViewByUser.map((r) => [r.userId, r._max.lastViewedAt])
    ),
    riffJoinMap: new Map(
      lastRiffJoinByUser.map((r) => [r.userId, r._max.joinedAt])
    ),
  };
}

export function latestActivityFor(
  user: { id: string; emailVerified: Date | null },
  maps: UserActivityMaps
): LatestUserActivity | null {
  const candidates: LatestUserActivity[] = [];
  if (user.emailVerified) {
    candidates.push({ at: user.emailVerified, kind: "signed in" });
  }
  const wroteAt = maps.pieceMap.get(user.id);
  if (wroteAt) candidates.push({ at: wroteAt, kind: "wrote" });
  const readAt = maps.readMap.get(user.id);
  if (readAt) candidates.push({ at: readAt, kind: "read" });
  const commentedAt = maps.commentMap.get(user.id);
  if (commentedAt) candidates.push({ at: commentedAt, kind: "commented" });
  const clubViewAt = maps.clubViewMap.get(user.id);
  if (clubViewAt) candidates.push({ at: clubViewAt, kind: "visited club" });
  const riffJoinAt = maps.riffJoinMap.get(user.id);
  if (riffJoinAt) candidates.push({ at: riffJoinAt, kind: "joined riff" });

  candidates.sort((a, b) => b.at.getTime() - a.at.getTime());
  return candidates[0] ?? null;
}
