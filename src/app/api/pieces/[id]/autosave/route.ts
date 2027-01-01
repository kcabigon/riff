import { logFailure } from "@/lib/log-failure";
import { NextResponse } from "next/server";
import { record } from "@/lib/insights/store";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth-utils";

// PATCH /api/pieces/[id]/autosave - Auto-save piece content (author only)
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id: pieceId } = await params;
    const {
      currentContent,
      title,
      subtitle,
      coverImage,
      wordCount,
      readLengthMin,
    } = await req.json();

    if (
      !currentContent &&
      title === undefined &&
      subtitle === undefined &&
      coverImage === undefined
    ) {
      return NextResponse.json(
        {
          error:
            "At least one of currentContent, title, subtitle, or coverImage is required",
        },
        { status: 400 }
      );
    }

    // Check if user is the author
    const piece = await prisma.piece.findUnique({
      where: { id: pieceId },
    });

    if (!piece) {
      return NextResponse.json({ error: "Piece not found" }, { status: 404 });
    }

    if (piece.authorId !== user.id) {
      return NextResponse.json(
        { error: "Only the author can edit this piece" },
        { status: 403 }
      );
    }

    // Build dynamic update data — at least one field will be present
    const data: {
      currentContent?: string;
      title?: string;
      subtitle?: string | null;
      coverImage?: string | null;
      wordCount?: number;
      readLengthMin?: number;
    } = {};
    if (currentContent) {
      data.currentContent = currentContent;
    }
    if (title !== undefined) {
      data.title = title.trim() || "Untitled";
    }
    if (subtitle !== undefined) {
      data.subtitle = subtitle.trim() || null;
    }
    if (coverImage !== undefined) {
      data.coverImage = coverImage || null;
    }
    if (typeof wordCount === "number") {
      data.wordCount = wordCount;
      data.readLengthMin =
        readLengthMin ?? Math.max(1, Math.round(wordCount / 200));
    }

    const updatedPiece = await prisma.piece.update({
      where: { id: pieceId },
      data,
      select: {
        id: true,
        updatedAt: true,
      },
    });

    if (data.wordCount !== undefined && data.wordCount > piece.wordCount) {
      const milestones = [
        [1, "first_word"],
        [10, "ten_words"],
        [100, "hundred_words"],
      ] as const;
      const savedWords = data.wordCount;
      await Promise.all(
        milestones
          .filter(([count]) => piece.wordCount < count && savedWords >= count)
          .map(([, kind]) =>
            record({ kind, userId: user.id, subjectId: pieceId }, pieceId)
          )
      );
    }

    // Re-anchor comments when content changes (Google Docs behavior)
    if (currentContent) {
      const comments = await prisma.comment.findMany({
        where: {
          pieceId,
          selectedText: { not: null },
        },
        select: {
          id: true,
          selectedText: true,
          selectionStart: true,
        },
      });

      for (const comment of comments) {
        if (!comment.selectedText) continue;

        // Image comments use a placeholder "[Image]" that never appears in the
        // HTML, so text-matching will always fail. Skip them — the frontend
        // uses a position-based heuristic to anchor image comments instead.
        if (comment.selectedText === "[Image]") continue;

        // Count all occurrences of selectedText in the new content
        const occurrences: number[] = [];
        let searchFrom = 0;
        while (true) {
          const idx = currentContent.indexOf(comment.selectedText, searchFrom);
          if (idx === -1) break;
          occurrences.push(idx);
          searchFrom = idx + 1;
        }

        if (occurrences.length === 1) {
          // Unique passage — safe to re-anchor
          const newIndex = occurrences[0];
          if (comment.selectionStart !== newIndex) {
            await prisma.comment.update({
              where: { id: comment.id },
              data: {
                selectionStart: newIndex,
                selectionEnd: newIndex + comment.selectedText.length,
              },
            });
          }
        } else if (comment.selectionStart !== null) {
          // 0 occurrences (deleted) or 2+ (ambiguous) — unanchor, preserve quote
          await prisma.comment.update({
            where: { id: comment.id },
            data: {
              selectionStart: null,
              selectionEnd: null,
            },
          });
        }
      }
    }

    return NextResponse.json({
      success: true,
      piece: updatedPiece,
    });
  } catch (error: any) {
    if (error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    logFailure("Error auto-saving piece:", error);
    return NextResponse.json(
      { error: "An error occurred while auto-saving the piece" },
      { status: 500 }
    );
  }
}
