import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { friendOfWhere } from "@/lib/friends";

// Resolve the actual thread context before searching names or delivering a bell.
export async function mentionAudience(
  pieceId: string,
  riffId: string | null,
  actorId: string
) {
  const piece = await prisma.piece.findUnique({
    where: { id: pieceId },
    select: {
      authorId: true,
      publishedAt: true,
      riffs: {
        where: {
          riffId: riffId ?? "",
          submittedAt: { not: null },
          riff: { status: "REVEALED" },
        },
        select: { riff: { select: { clubId: true } } },
        take: 1,
      },
    },
  });
  if (!piece || (riffId ? !piece.riffs.length : !piece.publishedAt))
    return null;
  const clubId = piece.riffs[0]?.riff.clubId ?? null;
  const readers: Prisma.UserWhereInput = {
    OR: [
      { id: piece.authorId },
      friendOfWhere(piece.authorId),
      ...(riffId ? [{ riffParticipations: { some: { riffId } } }] : []),
      ...(clubId ? [{ clubMemberships: { some: { clubId } } }] : []),
    ],
  };
  const actor = await prisma.user.findFirst({
    where: { id: actorId, AND: readers },
    select: { id: true },
  });
  if (!actor) return null;
  const candidates: Prisma.UserWhereInput = {
    id: { not: actorId },
    AND: [readers, { OR: [friendOfWhere(actorId), { id: piece.authorId }] }],
  };
  return { candidates, clubId };
}
