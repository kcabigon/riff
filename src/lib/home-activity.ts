import { prisma } from "@/lib/prisma";
import { friendOfWhere, type FriendSummary } from "@/lib/friends";
import { readComment } from "@/lib/comment-mentions";
import { isReaction } from "@/lib/reactions";

export interface HomeActivityItem {
  id: string;
  kind: "comment" | "reaction" | "piece";
  actor: FriendSummary;
  at: string;
  href: string;
  pieceTitle: string;
  isYourPiece: boolean;
  /** The newest comment's words, or the reaction's emoji. Empty for a piece. */
  text: string;
  /** How many comments and reactions this row stands for. */
  count: number;
}

const PERSON = {
  id: true,
  name: true,
  username: true,
  avatarUrl: true,
} as const;

const EXCERPT_LENGTH = 140;

/**
 * What other people have been doing lately on pieces this person can read:
 * comments and reactions, plus pieces friends published outside a riff.
 * Follows the read page's access rules, so every row opens. One person's
 * comments on one piece share a row, led by the newest.
 */
export async function getHomeActivity(
  userId: string,
  limit = 5
): Promise<HomeActivityItem[]> {
  const [comments, pieces] = await Promise.all([
    prisma.comment.findMany({
      where: {
        authorId: { not: userId },
        OR: [
          {
            riff: {
              status: "REVEALED",
              OR: [
                { club: { members: { some: { userId } } } },
                { participants: { some: { userId } } },
              ],
            },
          },
          {
            riffId: null,
            piece: {
              publishedAt: { not: null },
              OR: [{ authorId: userId }, { author: friendOfWhere(userId) }],
            },
          },
        ],
      },
      select: {
        id: true,
        content: true,
        riffId: true,
        createdAt: true,
        author: { select: PERSON },
        piece: { select: { id: true, title: true, authorId: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 60,
    }),
    prisma.piece.findMany({
      where: {
        authorId: { not: userId },
        author: friendOfWhere(userId),
        publishedAt: { not: null, lte: new Date() },
        // Pieces their author hid from their profile stay out of here too
        OR: [
          { visibility: null },
          { visibility: { visibility: { not: "PRIVATE" } } },
        ],
      },
      select: {
        id: true,
        title: true,
        publishedAt: true,
        author: { select: PERSON },
      },
      orderBy: { publishedAt: "desc" },
      take: limit,
    }),
  ]);

  const rows = new Map<string, HomeActivityItem>();
  for (const c of comments) {
    const key = `${c.author.id}|${c.piece.id}|${c.riffId ?? ""}`;
    const existing = rows.get(key);
    if (existing) {
      existing.count += 1;
      continue;
    }
    const { text } = readComment(c.content);
    const params = new URLSearchParams();
    if (c.riffId) params.set("riff", c.riffId);
    params.set("notify", "1");
    params.set("comment", c.id);
    rows.set(key, {
      id: c.id,
      kind: isReaction(text) ? "reaction" : "comment",
      actor: c.author,
      at: c.createdAt.toISOString(),
      href: `/read/${c.piece.id}?${params}`,
      pieceTitle: c.piece.title || "Untitled",
      isYourPiece: c.piece.authorId === userId,
      text: text.slice(0, EXCERPT_LENGTH),
      count: 1,
    });
  }

  return [
    ...rows.values(),
    ...pieces.map(
      (p): HomeActivityItem => ({
        id: p.id,
        kind: "piece",
        actor: p.author,
        at: p.publishedAt!.toISOString(),
        href: `/read/${p.id}`,
        pieceTitle: p.title || "Untitled",
        isYourPiece: false,
        text: "",
        count: 1,
      })
    ),
  ]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, limit);
}
