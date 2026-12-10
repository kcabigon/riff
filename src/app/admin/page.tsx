import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth-utils";
import { prisma } from "@/lib/prisma";
import AdminDashboard from "@/components/admin/AdminDashboard";
import { hasAdminAccess } from "@/lib/admin-access";

export const metadata = {
  title: "Admin Dashboard",
};

const NOTIFICATION_LABELS: Record<string, string> = {
  PIECES_VISIBLE: "Reading reminder",
  RIFF_DEADLINE_APPROACHING: "Riff reminder",
  RIFF_COMPLETED: "Riff revealed",
  RIFF_CREATED: "New riff",
  RIFF_STARTED: "Riff started",
  RIFF_DEADLINE_CHANGED: "Deadline changed",
  RIFF_INVITATION: "Riff invite",
  RIFF_PARTICIPANT_JOINED: "Joined riff",
  ALL_PIECES_SUBMITTED: "All submitted",
  PIECE_SUBMITTED_TO_RIFF: "Piece submitted",
  CLUB_INVITATION: "Club invite",
  CLUB_MEMBER_JOINED: "Club member joined",
  NEW_COMMENT: "New comment",
  COMMENT_REPLY: "Comment reply",
  COLLECTION_INVITE: "Collection invite",
  PIECE_ADDED_TO_COLLECTION: "Added to collection",
  CIRCLE_INVITATION: "Circle invite",
  NEW_PROMPT: "New prompt",
  PIECE_SUBMITTED: "Piece submitted",
};

export default async function AdminPage() {
  const session = await getSession();
  if (!session?.user) {
    redirect("/login");
  }
  if (!hasAdminAccess(session.user.email)) {
    redirect("/");
  }

  const [
    userCount,
    clubCount,
    riffCount,
    pieceCount,
    commentCount,
    riffsByStatus,
    totalWords,
    onboardedCount,
    allUsers,
    topClubs,
    recentPieces,
    lastPieceByUser,
    lastReadByUser,
    lastCommentByUser,
    lastClubViewByUser,
    lastRiffJoinByUser,
    latestNotifications,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.club.count(),
    prisma.riff.count(),
    prisma.piece.count(),
    prisma.comment.count(),
    prisma.riff.groupBy({
      by: ["status"],
      _count: true,
    }),
    prisma.piece.aggregate({
      _sum: { wordCount: true },
    }),
    prisma.user.count({
      where: { onboardingCompleted: true },
    }),
    prisma.user.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        firstName: true,
        lastName: true,
        email: true,
        emailVerified: true,
        emailNotifications: true,
        emailMarketing: true,
        createdAt: true,
        onboardingCompleted: true,
      },
    }),
    prisma.club.findMany({
      select: {
        id: true,
        name: true,
        _count: {
          select: {
            members: true,
            riffs: true,
          },
        },
      },
      orderBy: {
        members: { _count: "desc" },
      },
      take: 5,
    }),
    prisma.piece.findMany({
      orderBy: { createdAt: "desc" },
      take: 10,
      select: {
        id: true,
        title: true,
        wordCount: true,
        createdAt: true,
        author: {
          select: { firstName: true, lastName: true, name: true },
        },
      },
    }),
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
    prisma.notification.findMany({
      distinct: ["recipientId"],
      orderBy: [{ recipientId: "asc" }, { createdAt: "desc" }],
      select: {
        recipientId: true,
        type: true,
        createdAt: true,
      },
    }),
  ]);

  const pieceMap = new Map<string, Date | null>(
    lastPieceByUser.map((r) => [r.authorId, r._max.updatedAt])
  );
  const readMap = new Map<string, Date | null>(
    lastReadByUser.map((r) => [r.userId, r._max.readAt])
  );
  const commentMap = new Map<string, Date | null>(
    lastCommentByUser.map((r) => [r.authorId, r._max.createdAt])
  );
  const clubViewMap = new Map<string, Date | null>(
    lastClubViewByUser.map((r) => [r.userId, r._max.lastViewedAt])
  );
  const riffJoinMap = new Map<string, Date | null>(
    lastRiffJoinByUser.map((r) => [r.userId, r._max.joinedAt])
  );
  const notificationMap = new Map(
    latestNotifications.map((n) => [
      n.recipientId,
      {
        at: n.createdAt.toISOString(),
        label: NOTIFICATION_LABELS[n.type] ?? n.type.toLowerCase(),
      },
    ])
  );

  const riffStatusMap = Object.fromEntries(
    riffsByStatus.map((r: { status: string; _count: number }) => [
      r.status,
      r._count,
    ])
  );

  return (
    <AdminDashboard
      generatedAt={new Date().toISOString()}
      overview={{
        users: userCount,
        onboarded: onboardedCount,
        clubs: clubCount,
        riffs: riffCount,
        pieces: pieceCount,
        comments: commentCount,
        totalWords: totalWords._sum.wordCount ?? 0,
      }}
      riffsByStatus={{
        draft: riffStatusMap["DRAFT"] ?? 0,
        active: riffStatusMap["ACTIVE"] ?? 0,
        revealed: riffStatusMap["REVEALED"] ?? 0,
        completed: riffStatusMap["COMPLETED"] ?? 0,
      }}
      users={allUsers.map((u) => {
        const candidates: Array<{ at: Date; kind: string }> = [];
        if (u.emailVerified) {
          candidates.push({ at: u.emailVerified, kind: "signed in" });
        }
        const wroteAt = pieceMap.get(u.id);
        if (wroteAt) candidates.push({ at: wroteAt, kind: "wrote" });
        const readAt = readMap.get(u.id);
        if (readAt) candidates.push({ at: readAt, kind: "read" });
        const commentedAt = commentMap.get(u.id);
        if (commentedAt)
          candidates.push({ at: commentedAt, kind: "commented" });
        const clubViewAt = clubViewMap.get(u.id);
        if (clubViewAt)
          candidates.push({ at: clubViewAt, kind: "visited club" });
        const riffJoinAt = riffJoinMap.get(u.id);
        if (riffJoinAt)
          candidates.push({ at: riffJoinAt, kind: "joined riff" });

        candidates.sort((a, b) => b.at.getTime() - a.at.getTime());
        const latestActivity = candidates[0] ?? null;

        return {
          id: u.id,
          name:
            [u.firstName, u.lastName].filter(Boolean).join(" ") ||
            u.name ||
            "(no name)",
          email: u.email,
          joined: u.createdAt.toISOString(),
          onboarded: u.onboardingCompleted,
          emailNotifications: u.emailNotifications,
          emailMarketing: u.emailMarketing,
          lastLogin: u.emailVerified ? u.emailVerified.toISOString() : null,
          lastActive: latestActivity
            ? { at: latestActivity.at.toISOString(), kind: latestActivity.kind }
            : null,
          lastNotification: notificationMap.get(u.id) ?? null,
        };
      })}
      topClubs={topClubs.map((c) => ({
        id: c.id,
        name: c.name,
        members: c._count.members,
        riffs: c._count.riffs,
      }))}
      recentPieces={recentPieces.map((p) => ({
        id: p.id,
        title: p.title,
        wordCount: p.wordCount,
        created: p.createdAt.toISOString(),
        author:
          [p.author.firstName, p.author.lastName].filter(Boolean).join(" ") ||
          p.author.name ||
          "(no name)",
      }))}
    />
  );
}
