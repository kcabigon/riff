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
import { friendOfWhere, isFriendOf } from "@/lib/friends";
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

    if (typeof pieceId !== "string" || !pieceId) {
      return NextResponse.json(
        { error: "pieceId is required" },
        { status: 400 }
      );
    }

    if (riffId != null && (typeof riffId !== "string" || !riffId)) {
      return NextResponse.json({ error: "Invalid riffId" }, { status: 400 });
    }

    if (parentId != null && (typeof parentId !== "string" || !parentId)) {
      return NextResponse.json({ error: "Invalid parentId" }, { status: 400 });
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

    // A position is a whole number, or null: reacting to a passage the author
    // has since edited sends null for both (the autosave clears them).
    const isPosition = (value: unknown) =>
      value === null ||
      (Number.isInteger(value) &&
        (value as number) >= 0 &&
        (value as number) <= 2147483647);
    if (
      !parentId &&
      (!isPosition(selectionStart) ||
        !isPosition(selectionEnd) ||
        typeof selectedText !== "string" ||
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
    // Verify piece exists and get author
    const piece = await prisma.piece.findUnique({
      where: { id: pieceId },
      select: { id: true, authorId: true, publishedAt: true },
    });

    if (!piece) {
      return NextResponse.json({ error: "Piece not found" }, { status: 404 });
    }

    // Access: you can comment on what you can read. Everything is checked
    // against the piece and riff themselves; nothing the request says about
    // them is taken on trust.
    const isAuthor = piece.authorId === userId;
    // The riff's own club, for the stored comment and its notifications. The
    // clubId in the request decides nothing.
    let threadClubId: string | null = null;

    if (riffId) {
      // The same test /read/[pieceId] uses to pick the riffs a reader can
      // see a piece through; keep the two in step. The piece has to be
      // submitted to this riff, the riff has to be revealed, and the
      // commenter has to be a member of the riff's club, a participant, the
      // author, or a friend of the author.
      const pieceRiff = await prisma.pieceRiff.findFirst({
        where: {
          pieceId,
          riffId,
          submittedAt: { not: null },
          riff: { status: "REVEALED" },
          OR: [
            { riff: { club: { members: { some: { userId } } } } },
            { riff: { participants: { some: { userId } } } },
            { piece: { authorId: userId } },
            { piece: { author: friendOfWhere(userId) } },
          ],
        },
        select: { riff: { select: { clubId: true } } },
      });

      if (!pieceRiff) {
        return NextResponse.json(
          {
            error:
              "You must be a riff participant, club member, or friend of the author to comment",
          },
          { status: 403 }
        );
      }
      threadClubId = pieceRiff.riff.clubId;
    } else if (
      // Riff-less (standalone published piece): the piece must be published,
      // and the commenter must be its author or a friend of the author.
      !piece.publishedAt ||
      (!isAuthor && !(await isFriendOf(userId, piece.authorId)))
    ) {
      return NextResponse.json(
        { error: "You must be a friend of the author to comment" },
        { status: 403 }
      );
    }

    // If reply, validate parent exists and belongs to the same piece. This
    // comes after the access check so it tells a non-reader nothing.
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

    const selected: Mention[] = mentions;
    let verified: Mention[] = [];
    if (selected.length) {
      const audience = await mentionAudience(pieceId, riffId ?? null, userId);
      if (!audience || audience.clubId !== threadClubId) {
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
        riffId: riffId ?? null,
        clubId: threadClubId,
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
          clubId: threadClubId,
          riffId: riffId ?? null,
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
