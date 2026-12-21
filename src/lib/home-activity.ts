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
  /** How many written comments this row stands for. */
  comments: number;
  /** How many emoji reactions this row stands for. */
  reactions: number;
}

const PERSON = {
  id: true,
  name: true,
  username: true,
  avatarUrl: true,
} as const;

const EXCERPT_LENGTH = 140;

// How the profile page marks a piece its author chose not to list there
const HIDDEN_FROM_PROFILE = {
  visibility: { is: { visibility: "PRIVATE" } },
} as const;

/**
 * What other people have been doing lately on pieces this person can read:
 * comments and reactions, plus pieces friends published outside a riff.
 * Follows the read page's access rules, so every row opens, and leaves out
 * pieces a friend hid from their profile. One person's comments and reactions
 * on one piece share a row, led by their newest written comment if there is
 * one.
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
              OR: [
                { authorId: userId },
                { author: friendOfWhere(userId), NOT: HIDDEN_FROM_PROFILE },
              ],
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
        piece: {
          select: {
            id: true,
            title: true,
            authorId: true,
            riffs: { select: { riffId: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 60,
    }),
    prisma.piece.findMany({
      where: {
        authorId: { not: userId },
        author: friendOfWhere(userId),
        publishedAt: { not: null },
        NOT: HIDDEN_FROM_PROFILE,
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
    // A comment left behind in a riff its piece has since been pulled from
    // has nowhere to open.
    if (c.riffId && !c.piece.riffs.some((r) => r.riffId === c.riffId)) continue;

    const { text } = readComment(c.content);
    const reaction = isReaction(text);
    const params = new URLSearchParams();
    if (c.riffId) params.set("riff", c.riffId);
    params.set("notify", "1");
    params.set("comment", c.id);
    const lead = {
      kind: reaction ? ("reaction" as const) : ("comment" as const),
      href: `/read/${c.piece.id}?${params}`,
      text: text.slice(0, EXCERPT_LENGTH),
    };

    const key = `${c.author.id}|${c.piece.id}|${c.riffId ?? ""}`;
    const row = rows.get(key);
    if (!row) {
      rows.set(key, {
        id: c.id,
        ...lead,
        actor: c.author,
        at: c.createdAt.toISOString(),
        pieceTitle: c.piece.title || "Untitled",
        isYourPiece: c.piece.authorId === userId,
        comments: reaction ? 0 : 1,
        reactions: reaction ? 1 : 0,
      });
      continue;
    }
    if (reaction) {
      row.reactions += 1;
    } else {
      // Words say more than an emoji: the first written comment found (the
      // newest one) takes over a row that a reaction started.
      if (row.comments === 0) Object.assign(row, lead);
      row.comments += 1;
    }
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
        comments: 0,
        reactions: 0,
      })
    ),
  ]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, limit);
}
