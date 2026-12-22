import { logFailure } from "@/lib/log-failure";
import { mentionEventPrefix } from "@/lib/comment-mentions";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { REACTION_CONTENTS } from "@/lib/reactions";
import { requireAuth } from "@/lib/auth-utils";

// GET /api/notifications - List notifications for current user
export async function GET(req: Request) {
  try {
    const user = await requireAuth();
    const userId = user.id;
    const { searchParams } = new URL(req.url);
    const page = parseInt(searchParams.get("page") || "1", 10);
    const limit = parseInt(searchParams.get("limit") || "20", 10);

    const [notifications, total] = await Promise.all([
      prisma.notification.findMany({
        where: { recipientId: userId, isRead: false },
        include: {
          actor: {
            select: { id: true, name: true, username: true, avatarUrl: true },
          },
          club: { select: { id: true, name: true } },
          riff: {
            select: { id: true, title: true, clubId: true, volumeNumber: true },
          },
          piece: { select: { id: true, title: true, authorId: true } },
          comment: { select: { parentId: true, createdAt: true } },
        },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.notification.count({
        where: { recipientId: userId, isRead: false },
      }),
    ]);

    // A NEW_COMMENT delivered outside the usual top-level author group is a
    // direct mention. Keep its individual thread link and skip the group count.
    const enriched = await Promise.all(
      notifications.map(async ({ comment, ...n }) => {
        if (n.type !== "NEW_COMMENT" || !n.piece || !comment) return n;
        if (
          n.id.startsWith(mentionEventPrefix) ||
          n.piece.authorId !== userId ||
          comment.parentId !== null
        ) {
          return {
            ...n,
            type: "COMMENT_MENTION",
            mentionInReply: Boolean(comment.parentId),
          };
        }
        const anchor =
          comment.createdAt < n.createdAt ? comment.createdAt : n.createdAt;
        const since = {
          pieceId: n.piece.id,
          authorId: { not: userId },
          createdAt: { gte: anchor },
        };
        // Reactions are comments whose whole text is a reaction emoji;
        // they're counted apart so the bell can say which is which
        const [commentCount, reactionCount] = await Promise.all([
          prisma.comment.count({
            where: { ...since, content: { notIn: REACTION_CONTENTS } },
          }),
          prisma.comment.count({
            where: {
              ...since,
              parentId: null,
              content: { in: REACTION_CONTENTS },
            },
          }),
        ]);
        return { ...n, commentCount, reactionCount };
      })
    );

    return NextResponse.json({ notifications: enriched, total });
  } catch (error: any) {
    if (error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    logFailure("Error fetching notifications:", error);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}

// PATCH /api/notifications - Mark all as read
export async function PATCH() {
  try {
    const user = await requireAuth();
    const userId = user.id;

    await prisma.notification.updateMany({
      where: { recipientId: userId, isRead: false },
      data: { isRead: true },
    });

    return NextResponse.json({ success: true });
  } catch (error: any) {
    if (error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    logFailure("Error marking notifications read:", error);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
