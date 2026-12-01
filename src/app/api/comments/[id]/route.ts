import {
  readComment,
  storeComment,
  exposeComment,
  editedMentions,
  mentionEventPrefix,
} from "@/lib/comment-mentions";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth-utils";
import { isReaction } from "@/lib/reactions";
import { deleteImagesIfUnused } from "@/lib/delete-unused-images";

// PATCH /api/comments/[id] - Update comment (author only)
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id: commentId } = await params;
    const { content } = await req.json();

    if (!content || content.trim().length === 0) {
      return NextResponse.json(
        { error: "Comment content cannot be empty" },
        { status: 400 }
      );
    }

    // Check if user is the author
    const comment = await prisma.comment.findUnique({
      where: { id: commentId },
    });

    if (!comment) {
      return NextResponse.json({ error: "Comment not found" }, { status: 404 });
    }

    if (comment.authorId !== user.id) {
      return NextResponse.json(
        { error: "Only the comment author can update this comment" },
        { status: 403 }
      );
    }

    const previous = readComment(comment.content);
    const mentions = editedMentions(previous.text, content, previous.mentions);
    // Update comment
    const updatedComment = await prisma.comment.update({
      where: { id: commentId },
      data: {
        content: storeComment(content, mentions),
      },
      include: {
        author: {
          select: {
            id: true,
            name: true,
            username: true,
            avatarUrl: true,
          },
        },
      },
    });

    deleteImagesIfUnused(comment.content);

    return NextResponse.json({
      success: true,
      comment: exposeComment(updatedComment),
    });
  } catch (error: any) {
    if (error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    console.error("Error updating comment:", error);
    return NextResponse.json(
      { error: "An error occurred while updating the comment" },
      { status: 500 }
    );
  }
}

// DELETE /api/comments/[id] - Delete comment (author only)
export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id: commentId } = await params;

    // Check if user is the author
    const comment = await prisma.comment.findUnique({
      where: { id: commentId },
    });

    if (!comment) {
      return NextResponse.json({ error: "Comment not found" }, { status: 404 });
    }

    if (comment.authorId !== user.id) {
      return NextResponse.json(
        { error: "Only the comment author can delete this comment" },
        { status: 403 }
      );
    }

    // A reaction that has replies (left before reactions stopped taking
    // them) is a conversation now: taking it back would delete the replies
    // with it, so it stays
    if (comment.parentId === null && isReaction(comment.content)) {
      const replyCount = await prisma.comment.count({
        where: { parentId: commentId },
      });
      if (replyCount > 0) {
        return NextResponse.json(
          { error: "This reaction has replies, so it can't be removed" },
          { status: 409 }
        );
      }
    }

    // The piece author gets one unread "new comment" notification per piece,
    // attached to the first new comment; later comments don't add another.
    // Deleting that comment would delete the notification with it (cascade)
    // and leave the comments after it with none, so hand it to the next one.
    // Reactions are one-tap undo, so this comes up often.
    if (comment.parentId === null) {
      const unread = await prisma.notification.findMany({
        // A mention belongs to the comment that made it, so it goes with it
        where: {
          type: "NEW_COMMENT",
          commentId,
          isRead: false,
          NOT: { id: { startsWith: mentionEventPrefix } },
        },
        select: { id: true, recipientId: true },
      });
      for (const n of unread) {
        const next = await prisma.comment.findFirst({
          where: {
            pieceId: comment.pieceId,
            parentId: null,
            id: { not: commentId },
            authorId: { not: n.recipientId },
            createdAt: { gte: comment.createdAt },
          },
          orderBy: { createdAt: "asc" },
          select: { id: true, authorId: true },
        });
        if (next) {
          await prisma.notification.update({
            where: { id: n.id },
            data: { commentId: next.id, actorId: next.authorId },
          });
        }
      }
    }

    // Collected first: the delete cascades to replies.
    const replies = await prisma.comment.findMany({
      where: { parentId: commentId },
      select: { content: true },
    });

    // Delete comment (cascades to replies)
    await prisma.comment.delete({
      where: { id: commentId },
    });
    deleteImagesIfUnused(comment.content, ...replies.map((r) => r.content));

    return NextResponse.json({
      success: true,
      message: "Comment deleted successfully",
    });
  } catch (error: any) {
    if (error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    console.error("Error deleting comment:", error);
    return NextResponse.json(
      { error: "An error occurred while deleting the comment" },
      { status: 500 }
    );
  }
}
