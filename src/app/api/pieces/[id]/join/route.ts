import { logFailure } from "@/lib/log-failure";
import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-utils";
import { acceptPieceInvite } from "@/lib/piece-invite";

// POST /api/pieces/[id]/join — accept a friend invite delivered via a piece.
// Mirrors /api/clubs/[id]/join: possession of the link is the invite. The
// logic lives in src/lib/piece-invite.ts, shared with /pieces/[id]/accept.
export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id: pieceId } = await params;

    const result = await acceptPieceInvite(user.id, pieceId);
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status }
      );
    }

    return NextResponse.json({
      success: true,
      alreadyFriend: result.alreadyFriend,
    });
  } catch (error: unknown) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    logFailure("Error joining piece:", error);
    return NextResponse.json(
      { error: "An error occurred while joining this piece" },
      { status: 500 }
    );
  }
}
