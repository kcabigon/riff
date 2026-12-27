import type { Prisma } from "@prisma/client";
import { friendOfWhere } from "@/lib/friends";

// A public link grants the read-only page, without the discussion.
export const activePublicShare = {
  shareType: "PUBLIC",
  isPublic: true,
  isVisible: true,
} satisfies Prisma.ShareWhereInput;

// Friendship expands the audience of a revealed submission. An attached
// draft stays in the editor. Use the same rule for next/previous titles.
export function readableSubmissions(
  userId: string
): Prisma.PieceRiffWhereInput {
  return {
    submittedAt: { not: null },
    riff: { status: "REVEALED" },
    OR: [
      { riff: { club: { members: { some: { userId } } } } },
      { riff: { participants: { some: { userId } } } },
      { piece: { authorId: userId } },
      { piece: { author: friendOfWhere(userId) } },
    ],
  };
}
