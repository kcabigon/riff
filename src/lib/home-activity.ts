import { prisma } from "@/lib/prisma";
import { friendOfWhere, type FriendSummary } from "@/lib/friends";
import { readComment } from "@/lib/comment-mentions";
import { isReaction } from "@/lib/reactions";
import { isDateOnlyUtc } from "@/lib/riff-utils";

export interface HomeActivityItem {
  id: string;
  kind: "comment" | "reaction" | "piece";
  actor: FriendSummary;
  /** When it happened. For a piece this is its publish date, which is a
   * calendar day (see parsePieceDateInput), not a moment. */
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

// One row gathers a person's comments on a piece only this far back from
// their newest, so "left 4 comments" never counts ones from months ago.
const ROW_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
const HALF_DAY_MS = 12 * 60 * 60 * 1000;

// How the profile page marks a piece its author chose not to list there
const HIDDEN_FROM_PROFILE = {
  visibility: { is: { visibility: "PRIVATE" } },
} as const;

/**
 * What this person's friends have been doing lately on pieces they can read:
 * comments and reactions, plus pieces friends published outside a riff.
 * Comments on this person's own pieces count whoever left them. Follows the
 * read page's access rules, so every row opens, and leaves out pieces a
 * friend hid from their profile. One person's comments and reactions on one
 * piece share a row, led by their newest written comment if there is one.
 */
export async function getHomeActivity(
  userId: string,
  limit = 5
): Promise<HomeActivityItem[]> {
  const [comments, pieces] = await Promise.all([
    prisma.comment.findMany({
      where: {
        authorId: { not: userId },
        AND: [
          // Who: a friend, or anyone at all on this person's own piece. The
          // read page shows more people than that (a friend's other friends,
          // say), but Home doesn't put strangers in front of you.
          {
            OR: [
              { author: friendOfWhere(userId) },
              { piece: { authorId: userId } },
            ],
          },
          // Where: somewhere this person can read
          {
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
                    {
                      author: friendOfWhere(userId),
                      NOT: HIDDEN_FROM_PROFILE,
                    },
                  ],
                },
              },
            ],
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
      // By character, so the cut never lands inside an emoji
      text: Array.from(text).slice(0, EXCERPT_LENGTH).join(""),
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
    if (new Date(row.at).getTime() - c.createdAt.getTime() > ROW_WINDOW_MS) {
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

  // A publish date is saved as noon UTC of the day the author chose, so on
  // its own it can sit hours before or after the moment they published. Place
  // such a row at the end of its day, and never ahead of now.
  const now = Date.now();
  const placedAt = (item: HomeActivityItem) => {
    const time = new Date(item.at).getTime();
    if (item.kind !== "piece") return time;
    return Math.min(isDateOnlyUtc(item.at) ? time + HALF_DAY_MS : time, now);
  };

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
    .sort((a, b) => placedAt(b) - placedAt(a))
    .slice(0, limit);
}
