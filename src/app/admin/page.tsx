import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth-utils";
import { prisma } from "@/lib/prisma";
import AdminDashboard from "@/components/admin/AdminDashboard";
import { hasAdminAccess } from "@/lib/admin-access";
import { getFounderReplyTo } from "@/lib/resend";
import { fetchUserActivityMaps, latestActivityFor } from "@/lib/user-activity";

export const metadata = {
  title: "Admin Dashboard",
};

const NOTIFICATION_LABELS: Record<string, string> = {
  PIECES_VISIBLE: "Reading reminder",
  RIFF_DEADLINE_APPROACHING: "Riff reminder",
  RIFF_COMPLETED: "Riff revealed",
  RIFF_CREATED: "New riff",
  RIFF_STARTED: "Founder note",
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
  CIRCLE_INVITATION: "Dormant check-in",
  NEW_PROMPT: "New-user check-in",
  PIECE_SUBMITTED: "Draft nudge",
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
    weeklyWriting,
    activityMaps,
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
        _count: {
          select: {
            pieces: true,
            clubMemberships: true,
          },
        },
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
    // Keep individual drafts out of the query and the client payload.
    prisma.piece.aggregate({
      where: {
        createdAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) },
      },
      _count: { _all: true },
      _sum: { wordCount: true },
    }),
    fetchUserActivityMaps(),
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
      currentAdminEmail={session.user.email ?? ""}
      replyTo={getFounderReplyTo() ?? null}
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
        const latestActivity = latestActivityFor(u, activityMaps);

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
          pieceCount: u._count.pieces,
          clubCount: u._count.clubMemberships,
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
      weeklyWriting={{
        pieces: weeklyWriting._count._all,
        words: weeklyWriting._sum.wordCount ?? 0,
      }}
    />
  );
}
