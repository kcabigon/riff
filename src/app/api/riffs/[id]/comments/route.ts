import { logFailure } from "@/lib/log-failure";
import { exposeThread } from "@/lib/comment-mentions";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth-utils";
import { isAuthoredBy } from "@/lib/riff-utils";

// GET /api/riffs/[id]/comments — all top-level comments + replies for a revealed riff
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id: riffId } = await params;

    const riff = await prisma.riff.findUnique({
      where: { id: riffId },
      select: {
        clubId: true,
        status: true,
        club: {
          select: {
            members: { where: { userId: user.id }, select: { id: true } },
          },
        },
        participants: { where: { userId: user.id }, select: { id: true } },
      },
    });

    if (!riff) {
      return NextResponse.json({ error: "Riff not found" }, { status: 404 });
    }
    // Club riffs: club member. Clubless riffs: riff participant.
    const hasAccess = riff.clubId
      ? (riff.club?.members.length ?? 0) > 0
      : riff.participants.length > 0;
    if (!hasAccess) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (riff.status !== "REVEALED") {
      return NextResponse.json(
        { error: "Riff not yet revealed" },
        { status: 403 }
      );
    }

    const [rawComments, pieceReads] = await Promise.all([
      prisma.comment.findMany({
        where: { riffId, parentId: null },
        include: {
          author: { select: { id: true, name: true, avatarUrl: true } },
          piece: { select: { id: true, title: true, authorId: true } },
          replies: {
            include: {
              author: { select: { id: true, name: true, avatarUrl: true } },
            },
            orderBy: { createdAt: "asc" },
          },
        },
      }),
      prisma.pieceRead.findMany({
        where: { riffId, userId: user.id },
        select: { pieceId: true, readAt: true },
      }),
    ]);

    const readMap = new Map(pieceReads.map((r) => [r.pieceId, r.readAt]));

    const comments = rawComments
      .filter((c) => readMap.has(c.piece.id) || isAuthoredBy(c.piece, user.id))
      .sort((a, b) => {
        const aLatest =
          a.replies.length > 0
            ? Math.max(
                new Date(a.createdAt).getTime(),
                new Date(a.replies[a.replies.length - 1].createdAt).getTime()
              )
            : new Date(a.createdAt).getTime();
        const bLatest =
          b.replies.length > 0
            ? Math.max(
                new Date(b.createdAt).getTime(),
                new Date(b.replies[b.replies.length - 1].createdAt).getTime()
              )
            : new Date(b.createdAt).getTime();
        return bLatest - aLatest;
      })
      .map((c) => {
        const isOwnPiece = isAuthoredBy(c.piece, user.id);
        const readAt = readMap.get(c.piece.id);
        const commentIsNew =
          !!readAt && c.author.id !== user.id && c.createdAt > readAt;
        const replyIsNew =
          !!readAt &&
          c.replies.some(
            (r) => r.author.id !== user.id && r.createdAt > readAt
          );
        return { ...c, isNew: commentIsNew || replyIsNew, isOwnPiece };
      });

    return NextResponse.json({ comments: comments.map(exposeThread) });
  } catch (error: unknown) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    logFailure("Error fetching riff comments:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
