import {
  readComment,
  storeComment,
  exposeComment,
  editedMentions,
  validMentions,
  mentionEventId,
  mentionEventPrefix,
  type Mention,
} from "@/lib/comment-mentions";
import { mentionAudience } from "@/lib/mention-readers";
import { firstNameOf } from "@/lib/names";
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
    const { content, mentions: submitted } = await req.json();

    if (typeof content !== "string" || content.trim().length === 0) {
      return NextResponse.json(
        { error: "Comment content cannot be empty" },
        { status: 400 }
      );
    }
    if (submitted !== undefined && !validMentions(content, submitted)) {
      return NextResponse.json({ error: "Invalid mention" }, { status: 400 });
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
    let mentions: Mention[];
    let addedIds: string[] = [];
    if (submitted === undefined) {
      // A plain-text edit keeps the mentions it didn't touch and adds none.
      mentions = editedMentions(previous.text, content, previous.mentions);
    } else {
      // The mention composer sends the full list. A mention already on the
      // comment stays exactly as it was stored. Anything else (a new person,
      // or someone already mentioned who has since changed their name) must be
      // someone the author can mention on this piece right now, under their
      // current name.
      const selected: Mention[] = submitted;
      const pair = (m: { id: string; label: string }) => `${m.id}\n${m.label}`;
      const allowed = new Set(previous.mentions.map(pair));
      const already = new Set(previous.mentions.map((m) => m.id));
      const toVerify = [
        ...new Set(
          selected.filter((m) => !allowed.has(pair(m))).map((m) => m.id)
        ),
      ];
      if (toVerify.length) {
        // Same rule as posting: the read page can only open a top-level
        // comment or a direct reply, so a mention any deeper would send a
        // bell that leads nowhere.
        if (comment.parentId) {
          const parent = await prisma.comment.findUnique({
            where: { id: comment.parentId },
            select: { parentId: true },
          });
          if (parent?.parentId) {
            return NextResponse.json(
              { error: "Mentions aren't supported in nested replies" },
              { status: 400 }
            );
          }
        }
        const audience = await mentionAudience(
          comment.pieceId,
          comment.riffId,
          user.id
        );
        if (audience && audience.clubId === comment.clubId) {
          const people = await prisma.user.findMany({
            where: { AND: [audience.candidates, { id: { in: toVerify } }] },
            select: { id: true, firstName: true, name: true, username: true },
          });
          for (const p of people) {
            allowed.add(pair({ id: p.id, label: firstNameOf(p) }));
          }
        }
      }
      mentions = selected.filter((m) => allowed.has(pair(m)));
      addedIds = [
        ...new Set(mentions.map((m) => m.id).filter((id) => !already.has(id))),
      ];
    }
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

    // Bell for people this edit mentioned for the first time. The id is fixed
    // per comment and person, so someone mentioned, removed and mentioned
    // again is not notified twice.
    if (addedIds.length) {
      try {
        await prisma.$transaction(async (tx) => {
          const existing = await tx.notification.findMany({
            where: {
              id: { in: addedIds.map((id) => mentionEventId(commentId, id)) },
            },
            select: { recipientId: true },
          });
          const notified = new Set(existing.map((n) => n.recipientId));
          const fresh = addedIds.filter((id) => !notified.has(id));
          if (!fresh.length) return;
          // Someone still holding an unread "replied to your comment" bell
          // for this same reply gets the mention in its place, not a second
          // bell. Posting a reply that mentions them does the same.
          await tx.notification.deleteMany({
            where: {
              type: "COMMENT_REPLY",
              commentId,
              isRead: false,
              recipientId: { in: fresh },
            },
          });
          await tx.notification.createMany({
            data: fresh.map((recipientId) => ({
              id: mentionEventId(commentId, recipientId),
              type: "NEW_COMMENT" as const,
              recipientId,
              actorId: user.id,
              pieceId: comment.pieceId,
              clubId: comment.clubId,
              riffId: comment.riffId,
              commentId,
            })),
            skipDuplicates: true,
          });
        });
      } catch (error) {
        console.error(
          "Error creating mention notifications for comment",
          commentId,
          error
        );
      }
    }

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
