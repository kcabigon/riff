import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth-utils";
import { prisma } from "@/lib/prisma";
import { acceptPieceInvite } from "@/lib/piece-invite";

// GET /pieces/[id]/accept — where the magic link from a piece invite lands.
// The person already said yes by tapping "Let's riff" and then the email
// link, so this finishes the job without showing the invite page again:
//   - not signed in → back to the invite page
//   - no name yet   → the onboarding name page, which comes back here
//   - otherwise     → become friends with the author, then read the piece
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: pieceId } = await params;
  const to = (path: string) =>
    NextResponse.redirect(new URL(path, request.url));
  const invitePage = `/pieces/${pieceId}/join`;

  const session = await getSession();
  if (!session?.user) return to(invitePage);

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { firstName: true, onboardingCompleted: true },
  });
  if (!user) return to(invitePage);

  if (!user.firstName) {
    const next = `/pieces/${pieceId}/accept`;
    return to(`/onboarding/name?next=${encodeURIComponent(next)}`);
  }

  // Someone who named themselves on an older flow but never finished it
  // would otherwise be sent back to onboarding by post-login later.
  if (!user.onboardingCompleted) {
    await prisma.user.update({
      where: { id: session.user.id },
      data: { onboardingStep: "COMPLETED", onboardingCompleted: true },
    });
  }

  const result = await acceptPieceInvite(session.user.id, pieceId);

  // Your own piece: just read it. Any other failure (piece gone, not
  // revealed yet) goes back to the invite page, which explains itself.
  if (result.ok || result.status === 400) return to(`/read/${pieceId}`);
  return to(invitePage);
}
