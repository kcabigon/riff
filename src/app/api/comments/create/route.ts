import { firstNameOf } from "@/lib/names";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth-utils";
import { mentionAudience } from "@/lib/mention-readers";
import {
  validMentions,
  storeComment,
  exposeComment,
  mentionEventId,
  mentionEventPrefix,
  type Mention,
} from "@/lib/comment-mentions";
import { isFriendOf } from "@/lib/friends";
import { isReaction } from "@/lib/reactions";

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    const userId = user.id;
    const {
      content,
      pieceId,
      riffId,
      clubId,
      selectionStart,
      selectionEnd,
      selectedText,
      parentId,
      mentions = [],
    } = await req.json();

    // Validate required fields
    if (typeof content !== "string" || !content.trim()) {
      return NextResponse.json(
        { error: "Comment content is required" },
        { status: 400 }
      );
    }

    if (!pieceId) {
      return NextResponse.json(
        { error: "pieceId is required" },
        { status: 400 }
      );
    }

    // clubId is only present for comments on a club riff — a clubless (open)
    // riff has riffId but no clubId, and a standalone published piece has
    // neither. clubId without riffId never corresponds to a real posting flow.
    if (!riffId && clubId) {
      return NextResponse.json(
        { error: "clubId requires riffId" },
        { status: 400 }
      );
    }

    if (
      !parentId &&
      (selectionStart === undefined ||
        selectionEnd === undefined ||
        !selectedText)
    ) {
      return NextResponse.json(
        {
          error:
            "selectionStart, selectionEnd, and selectedText are required — all comments must be anchored to a text selection",
        },
        { status: 400 }
      );
    }

    if (!validMentions(content, mentions)) {
      return NextResponse.json({ error: "Invalid mention" }, { status: 400 });
    }
    // If reply, validate parent exists and belongs to the same piece
    let parentAuthorId: string | null = null;
    if (parentId) {
      const parentComment = await prisma.comment.findUnique({
        where: { id: parentId },
        select: {
          authorId: true,
          pieceId: true,
          riffId: true,
          parentId: true,
          content: true,
        },
      });
      if (
        !parentComment ||
        parentComment.pieceId !== pieceId ||
        parentComment.riffId !== (riffId ?? null)
      ) {
        return NextResponse.json(
          { error: "Parent comment not found" },
          { status: 404 }
        );
      }
      // Reactions take no replies: taking one back deletes it, and a reply
      // would be deleted with it
      if (isReaction(parentComment.content)) {
        return NextResponse.json(
          { error: "Reactions can't be replied to" },
          { status: 400 }
        );
      }
      if (mentions.length > 0 && parentComment.parentId) {
        return NextResponse.json(
          { error: "Mentions aren't supported in nested replies" },
          { status: 400 }
        );
      }
      parentAuthorId = parentComment.authorId;
    }

    // Verify piece exists and get author
    const piece = await prisma.piece.findUnique({
      where: { id: pieceId },
      select: { id: true, authorId: true, publishedAt: true },
    });

    if (!piece) {
      return NextResponse.json({ error: "Piece not found" }, { status: 404 });
    }

    // Auth: user must be a riff participant OR the piece author
    const isAuthor = piece.authorId === userId;

    if (!isAuthor) {
      if (riffId) {
        const isParticipant = await prisma.riffParticipant.findUnique({
          where: { riffId_userId: { riffId, userId } },
          select: { id: true },
        });

        if (!isParticipant) {
          // Also allow club members who have read access (riff is REVEALED),
          // or a Friend of the author (clubmate elsewhere, or riffmate) — same
          // relation that grants read access on /read/[pieceId]. Clubless
          // (open) riffs have no club, so the member check is skipped there.
          const isMember = clubId
            ? await prisma.clubMember.findFirst({
                where: { clubId, userId },
                select: { id: true },
              })
            : null;

          if (!isMember && !(await isFriendOf(userId, piece.authorId))) {
            return NextResponse.json(
              {
                error:
                  "You must be a riff participant, club member, or friend of the author to comment",
              },
              { status: 403 }
            );
          }
        }
      } else {
        // Riff-less (standalone published piece) — no riff/club membership
        // to check against, so access mirrors /read/[pieceId]: the piece
        // must be published, and the commenter must be a friend of the author.
        if (!piece.publishedAt || !(await isFriendOf(userId, piece.authorId))) {
          return NextResponse.json(
            {
              error: "You must be a friend of the author to comment",
            },
            { status: 403 }
          );
        }
      }
    }

    const selected: Mention[] = mentions;
    let verified: Mention[] = [];
    if (selected.length) {
      const audience = await mentionAudience(pieceId, riffId ?? null, userId);
      if (!audience || audience.clubId !== (clubId ?? null)) {
        return NextResponse.json(
          { error: "Thread unavailable" },
          { status: 403 }
        );
      }
      const people = await prisma.user.findMany({
        where: {
          AND: [audience.candidates, { id: { in: selected.map((m) => m.id) } }],
        },
        select: { id: true, firstName: true, name: true, username: true },
      });
      // A rename or access change while composing must never ping the wrong person.
      const labels = new Map(people.map((p) => [p.id, firstNameOf(p)]));
      verified = selected.filter((m) => labels.get(m.id) === m.label);
    }

    const comment = await prisma.comment.create({
      data: {
        content: storeComment(content, verified),
        pieceId,
        riffId,
        clubId,
        authorId: userId,
        selectionStart: parentId ? null : selectionStart,
        selectionEnd: parentId ? null : selectionEnd,
        selectedText: parentId ? null : selectedText,
        parentId: parentId ?? null,
      },
      include: {
        author: {
          select: { id: true, name: true, username: true, avatarUrl: true },
        },
      },
    });
    try {
      await prisma.$transaction(async (tx) => {
        const event = {
          actorId: userId,
          pieceId,
          clubId,
          riffId,
          commentId: comment.id,
        };
        const usualRecipient = parentId ? parentAuthorId : piece.authorId;
        const mentionedIds = new Set(verified.map((m) => m.id));
        if (mentionedIds.size) {
          await tx.notification.createMany({
            data: [...mentionedIds].map((recipientId) => ({
              ...event,
              id: mentionEventId(comment.id, recipientId),
              type: "NEW_COMMENT",
              recipientId,
            })),
          });
        }
        if (
          !usualRecipient ||
          usualRecipient === userId ||
          mentionedIds.has(usualRecipient)
        )
          return;
        if (parentId) {
          await tx.notification.create({
            data: {
              ...event,
              type: "COMMENT_REPLY",
              recipientId: usualRecipient,
            },
          });
        } else {
          const existing = await tx.notification.findFirst({
            where: {
              type: "NEW_COMMENT",
              recipientId: usualRecipient,
              pieceId,
              isRead: false,
              NOT: { id: { startsWith: mentionEventPrefix } },
              comment: { parentId: null },
            },
            select: { id: true },
          });
          if (existing) return;
          await tx.notification.create({
            data: {
              ...event,
              type: "NEW_COMMENT",
              recipientId: usualRecipient,
              createdAt: comment.createdAt,
            },
          });
        }
      });
    } catch (error) {
      console.error(
        "Error creating notifications for comment",
        comment.id,
        error
      );
    }

    return NextResponse.json(
      { success: true, comment: exposeComment(comment) },
      { status: 201 }
    );
  } catch (error: any) {
    if (error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("Error creating comment:", error);
    return NextResponse.json(
      { error: "An error occurred while creating the comment" },
      { status: 500 }
    );
  }
}
