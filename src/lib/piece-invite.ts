import { logFailure } from "@/lib/log-failure";
import { prisma } from "@/lib/prisma";
import { isFriendOf } from "@/lib/friends";
import { getBaseUrl } from "@/lib/env";
import { firstNameOf } from "@/lib/names";
import { sendPieceInviteAcceptedEmail } from "@/lib/resend";

export type AcceptPieceInviteResult =
  | { ok: true; alreadyFriend: boolean }
  | { ok: false; status: 400 | 403 | 404; error: string };

/**
 * Accept a friend invite delivered via a piece. Possession of the link is
 * the invite, no separate token model. Grants full mutual Friends access to
 * the author, not just this piece — see src/lib/friends.ts.
 *
 * Shared by POST /api/pieces/[id]/join (the "Let's riff" button) and
 * GET /pieces/[id]/accept (where the magic link lands).
 */
export async function acceptPieceInvite(
  userId: string,
  pieceId: string
): Promise<AcceptPieceInviteResult> {
  const piece = await prisma.piece.findUnique({
    where: { id: pieceId },
    include: {
      versions: { orderBy: { versionNumber: "desc" }, take: 1 },
      riffs: {
        where: { submittedAt: { not: null } },
        select: { riff: { select: { status: true } } },
      },
    },
  });

  if (!piece) {
    return { ok: false, status: 404, error: "Piece not found" };
  }

  if (piece.authorId === userId) {
    return { ok: false, status: 400, error: "You can't join your own piece" };
  }

  const isRevealed =
    piece.publishedAt !== null ||
    piece.riffs.some(
      (r) => r.riff.status === "REVEALED" || r.riff.status === "COMPLETED"
    );

  if (!isRevealed) {
    return {
      ok: false,
      status: 403,
      error: "This piece isn't available to join yet",
    };
  }

  // Idempotent — already friends via this or any other source (club,
  // riff, or a prior individual share).
  if (await isFriendOf(userId, piece.authorId)) {
    return { ok: true, alreadyFriend: true };
  }

  const nextVersionNumber = (piece.versions[0]?.versionNumber ?? 0) + 1;
  const version = await prisma.pieceVersion.create({
    data: {
      pieceId,
      versionNumber: nextVersionNumber,
      title: piece.title,
      content: piece.currentContent,
      excerpt: piece.currentExcerpt,
    },
  });

  await prisma.share.create({
    data: {
      pieceId,
      versionId: version.id,
      shareType: "INDIVIDUAL",
      sharedWithId: userId,
      isVisible: true,
    },
  });

  // Tell the author their invite worked — only reached for a new
  // friendship, since existing friends returned above. Isolated so a mail
  // failure can't undo a join that already happened.
  try {
    const [author, accepter] = await Promise.all([
      prisma.user.findUnique({
        where: { id: piece.authorId },
        select: { email: true, emailNotifications: true },
      }),
      prisma.user.findUnique({
        where: { id: userId },
        select: { firstName: true, name: true, username: true },
      }),
    ]);
    if (author?.emailNotifications) {
      await sendPieceInviteAcceptedEmail({
        email: author.email,
        accepterName: firstNameOf(accepter),
        pieceTitle: piece.title,
        friendsUrl: `${getBaseUrl()}/home`,
      });
    }
  } catch (err) {
    logFailure("[notification error] piece invite accepted:", err);
  }

  return { ok: true, alreadyFriend: false };
}
