import { logFailure } from "@/lib/log-failure";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth-utils";
import { deleteImagesIfUnused } from "@/lib/delete-unused-images";

const MAX_URLS = 500;

// POST /api/pieces/[id]/release-images
// Body: { urls: string[] }
// Sent once when the writer leaves the editor, listing images that were in the
// piece during the session but aren't any more. Deleting them while editing
// would break cut-and-paste (autosave runs half a second after a cut), so it
// waits until now. Each image is deleted only if nothing links to it.
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id: pieceId } = await params;
    const { urls } = (await req.json()) as { urls?: unknown };

    if (
      !Array.isArray(urls) ||
      urls.length > MAX_URLS ||
      !urls.every((u) => typeof u === "string")
    ) {
      return NextResponse.json({ error: "Invalid urls" }, { status: 400 });
    }

    const piece = await prisma.piece.findUnique({
      where: { id: pieceId },
      select: { authorId: true },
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

    deleteImagesIfUnused(...(urls as string[]));

    return new NextResponse(null, { status: 204 });
  } catch (error: unknown) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    logFailure("Error releasing images:", error);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
