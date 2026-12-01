// Club Wrapped: a club's year in review, worked out from what Riff already
// stores. Only revealed riffs count, so nothing still being written, no
// drafts and no private pieces ever show up in it.
import { prisma } from "@/lib/prisma";
import { isProduction } from "@/lib/env";
import { firstNameOf } from "@/lib/names";
import { isReaction } from "@/lib/reactions";
import { readComment } from "@/lib/comment-mentions";
import { extractAllImages } from "@/lib/extract-first-image";
import { getRiffDisplayTitle } from "@/lib/riff-utils";

// A club needs more than this many revealed riffs in the year to get one
export const WRAPPED_MIN_RIFFS = 3;

// The mosaic shows every image up to this many (tiles get tiny past it)
const MAX_MOSAIC_IMAGES = 400;

// Submitting with less than this left counts as cutting it close
const CLOSE_CALL_MINUTES = 24 * 60;

// Wrapped shows from December 1 through January 31 and covers the calendar
// year that's ending. Outside production it's always on, for building it.
export function wrappedYearFor(now: Date = new Date()): number | null {
  const month = now.getMonth(); // 0 = January
  if (month === 11) return now.getFullYear();
  if (month === 0) return now.getFullYear() - 1;
  if (!isProduction()) return now.getFullYear();
  return null;
}

export interface WrappedPerson {
  id: string;
  name: string; // first name
  fullName: string | null;
  username: string | null;
  avatarUrl: string | null;
}

export interface WrappedPiece {
  id: string;
  title: string;
  authorId: string;
  coverImage: string | null;
  wordCount: number;
  riffTitle: string;
}

export interface WrappedRiff {
  id: string;
  title: string; // "Volume 3: Summer Stories"
  rawTitle: string | null; // the title as typed, for the reveal card
  volumeNumber: number | null;
  // Its pieces' covers, for the reveal card (the riff's cover strip)
  covers: {
    id: string;
    title: string;
    coverImage: string | null;
    wordCount: number;
  }[];
  prompt: string | null;
  deadline: string | null;
  pieceCount: number;
  wordCount: number;
  responseCount: number; // comments + reactions
}

export interface ClubWrapped {
  year: number;
  club: { id: string; name: string; bannerImage: string | null };
  members: (WrappedPerson & { joinedAt: string })[];
  totals: {
    riffs: number;
    pieces: number;
    words: number;
    comments: number;
    reactions: number;
    images: number;
    reads: number;
  };
  riffs: WrappedRiff[];
  pieces: WrappedPiece[]; // every piece, in riff order, for the library wall
  // Leaderboards, top first
  mostPieces: { personId: string; count: number }[];
  mostWords: { personId: string; count: number }[];
  // Who left the most comments (reactions don't count), each with a few of
  // their comments to show
  mostComments: {
    personId: string;
    count: number;
    samples: { text: string; pieceTitle: string; pieceAuthorId: string }[];
  }[];
  longestPieces: WrappedPiece[];
  mostDiscussed: (WrappedPiece & {
    comments: number;
    reactions: number;
  })[];
  // The passages people responded to most
  lines: {
    text: string;
    pieceId: string;
    pieceTitle: string;
    coverImage: string | null; // the line's piece, shown behind it
    authorId: string;
    responses: number;
    reactions: string[]; // the emoji left on it, most used first
  }[];
  topPrompt: WrappedRiff | null;
  reading: {
    rate: number; // 0–1: reads of each other's pieces out of all possible
    readEverything: string[]; // people who read every piece they could
  };
  pairs: { readerId: string; authorId: string; responses: number }[];
  showingUp: {
    neverMissed: string[]; // submitted to every riff since joining
    closestCalls: {
      personId: string;
      pieceId: string;
      pieceTitle: string;
      minutesToSpare: number;
    }[];
    late: { personId: string; count: number }[];
    lateTotal: number;
  };
  images: string[]; // every distinct image, covers first, for the mosaic
  soundtrack: { embedUrl: string; pieceTitle: string; authorId: string }[];
  // Where the closing slide sends people
  nextRiff: { id: string; title: string } | null;
  people: Record<string, WrappedPerson>;
}

const SPOTIFY_SRC =
  /<div[^>]*data-spotify-embed[^>]*>\s*<iframe[^>]+src=["']([^"']+)["']/gi;

function spotifyEmbeds(html: string): string[] {
  const urls: string[] = [];
  let m;
  SPOTIFY_SRC.lastIndex = 0;
  while ((m = SPOTIFY_SRC.exec(html)) !== null) urls.push(m[1]);
  return urls;
}

// Prefers passages that read like a whole line: a sentence or two, not a
// fragment and not a paragraph
function sentenceScore(text: string): number {
  const len = text.length;
  const lengthFit = len < 40 ? len / 40 : len > 220 ? 220 / len : 1;
  return lengthFit + (/[.!?"”]$/.test(text) ? 0.5 : 0);
}

function topCounts(
  counts: Map<string, number>,
  limit: number
): { personId: string; count: number }[] {
  return [...counts.entries()]
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([personId, count]) => ({ personId, count }));
}

const bump = (map: Map<string, number>, key: string, by = 1) =>
  map.set(key, (map.get(key) ?? 0) + by);

// Returns null when the viewer isn't a member, it isn't Wrapped season, or
// the club had too few riffs that year.
export async function getClubWrapped(
  clubId: string,
  viewerId: string,
  now: Date = new Date()
): Promise<ClubWrapped | null> {
  const year = wrappedYearFor(now);
  if (year === null) return null;
  const yearStart = new Date(year, 0, 1);
  const yearEnd = new Date(year + 1, 0, 1);

  const club = await prisma.club.findFirst({
    where: {
      id: clubId,
      isArchived: false,
      members: { some: { userId: viewerId } },
    },
    select: {
      id: true,
      name: true,
      bannerImage: true,
      members: {
        select: {
          joinedAt: true,
          user: {
            select: {
              id: true,
              name: true,
              firstName: true,
              username: true,
              avatarUrl: true,
            },
          },
        },
        orderBy: { joinedAt: "asc" },
      },
    },
  });
  if (!club) return null;

  // A riff belongs to the year its deadline fell in
  const riffs = await prisma.riff.findMany({
    where: {
      clubId,
      status: { in: ["REVEALED", "COMPLETED"] },
      deadline: { gte: yearStart, lt: yearEnd },
    },
    select: {
      id: true,
      title: true,
      prompt: true,
      status: true,
      deadline: true,
      volumeNumber: true,
      pieces: {
        where: { submittedAt: { not: null } },
        select: {
          submittedAt: true,
          piece: {
            select: {
              id: true,
              title: true,
              authorId: true,
              coverImage: true,
              wordCount: true,
              currentContent: true,
              author: {
                select: {
                  id: true,
                  name: true,
                  firstName: true,
                  username: true,
                  avatarUrl: true,
                },
              },
            },
          },
        },
      },
    },
    orderBy: [{ deadline: "asc" }],
  });
  if (riffs.length < WRAPPED_MIN_RIFFS) return null;

  const riffIds = riffs.map((r) => r.id);
  const [comments, reads, nextRiff, revealedCount] = await Promise.all([
    prisma.comment.findMany({
      where: { riffId: { in: riffIds } },
      select: {
        content: true,
        pieceId: true,
        riffId: true,
        authorId: true,
        parentId: true,
        selectedText: true,
      },
    }),
    prisma.pieceRead.findMany({
      where: { riffId: { in: riffIds } },
      select: { userId: true, pieceId: true, riffId: true },
    }),
    prisma.riff.findFirst({
      where: { clubId, status: "ACTIVE" },
      select: { id: true, title: true, status: true, volumeNumber: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.riff.count({
      where: { clubId, status: { in: ["REVEALED", "COMPLETED"] } },
    }),
  ]);

  // Everyone who appears: current members plus anyone who wrote that year
  // and has since left
  const people: Record<string, WrappedPerson> = {};
  const addPerson = (u: {
    id: string;
    name: string | null;
    firstName: string | null;
    username: string | null;
    avatarUrl: string | null;
  }) => {
    people[u.id] ??= {
      id: u.id,
      name: firstNameOf(u),
      fullName: u.name,
      username: u.username,
      avatarUrl: u.avatarUrl,
    };
  };
  club.members.forEach((m) => addPerson(m.user));
  riffs.forEach((r) => r.pieces.forEach((p) => addPerson(p.piece.author)));

  // Pieces, once each, in riff order
  const pieceById = new Map<string, WrappedPiece & { html: string }>();
  const pieceRiff = new Map<string, string>();
  for (const r of riffs) {
    const riffTitle = getRiffDisplayTitle(r);
    for (const pr of r.pieces) {
      if (pieceById.has(pr.piece.id)) continue;
      pieceRiff.set(pr.piece.id, r.id);
      pieceById.set(pr.piece.id, {
        id: pr.piece.id,
        title: pr.piece.title || "Untitled",
        authorId: pr.piece.authorId,
        coverImage: pr.piece.coverImage,
        wordCount: pr.piece.wordCount,
        riffTitle,
        html: pr.piece.currentContent,
      });
    }
  }
  const allPieces = [...pieceById.values()];
  const stripHtml = (p: WrappedPiece & { html: string }): WrappedPiece => ({
    id: p.id,
    title: p.title,
    authorId: p.authorId,
    coverImage: p.coverImage,
    wordCount: p.wordCount,
    riffTitle: p.riffTitle,
  });

  // Responses: only those on the year's pieces, by someone other than the author
  const authorOf = (pieceId: string) => pieceById.get(pieceId)?.authorId;
  const pieceComments = new Map<string, number>();
  const pieceReactions = new Map<string, number>();
  const riffResponses = new Map<string, number>();
  const pairCounts = new Map<string, number>();
  const lineMap = new Map<
    string,
    {
      text: string;
      pieceId: string;
      people: Set<string>;
      emoji: Map<string, number>;
    }
  >();
  let commentTotal = 0;
  let reactionTotal = 0;
  const commentsBy = new Map<string, number>();
  for (const c of comments) {
    const author = authorOf(c.pieceId);
    if (!author) continue;
    const reaction = isReaction(c.content);
    if (reaction) {
      reactionTotal++;
      bump(pieceReactions, c.pieceId);
    } else {
      commentTotal++;
      bump(pieceComments, c.pieceId);
      bump(commentsBy, c.authorId);
    }
    if (c.riffId) bump(riffResponses, c.riffId);
    if (c.authorId === author) continue;
    bump(pairCounts, `${c.authorId}|${author}`);
    const text = c.selectedText?.trim();
    if (!c.parentId && text && text !== "[Image]" && text.length >= 25) {
      const key = `${c.pieceId}|${text}`;
      const line = lineMap.get(key) ?? {
        text,
        pieceId: c.pieceId,
        people: new Set<string>(),
        emoji: new Map<string, number>(),
      };
      line.people.add(c.authorId);
      if (reaction) bump(line.emoji, c.content.trim());
      lineMap.set(key, line);
    }
  }

  // Writing volume
  const piecesBy = new Map<string, number>();
  const wordsBy = new Map<string, number>();
  for (const p of allPieces) {
    bump(piecesBy, p.authorId);
    bump(wordsBy, p.authorId, p.wordCount);
  }

  const riffSummaries: WrappedRiff[] = riffs.map((r) => {
    const own = r.pieces.map((p) => p.piece);
    return {
      id: r.id,
      title: getRiffDisplayTitle(r),
      rawTitle: r.title,
      volumeNumber: r.volumeNumber,
      covers: own.map((p) => ({
        id: p.id,
        title: p.title || "Untitled",
        coverImage: p.coverImage,
        wordCount: p.wordCount,
      })),
      prompt: r.prompt,
      deadline: r.deadline?.toISOString() ?? null,
      pieceCount: own.length,
      wordCount: own.reduce((s, p) => s + p.wordCount, 0),
      responseCount: riffResponses.get(r.id) ?? 0,
    };
  });

  // Reading: a member could read a piece if they were in the club by its
  // deadline and didn't write it
  const joinedAt = new Map(club.members.map((m) => [m.user.id, m.joinedAt]));
  const readSet = new Set(reads.map((r) => `${r.userId}|${r.pieceId}`));
  const possibleBy = new Map<string, number>();
  const readBy = new Map<string, number>();
  let possible = 0;
  let done = 0;
  for (const r of riffs) {
    for (const pr of r.pieces) {
      if (pieceRiff.get(pr.piece.id) !== r.id) continue;
      for (const [memberId, joined] of joinedAt) {
        if (memberId === pr.piece.authorId) continue;
        if (r.deadline && joined > r.deadline) continue;
        possible++;
        bump(possibleBy, memberId);
        if (readSet.has(`${memberId}|${pr.piece.id}`)) {
          done++;
          bump(readBy, memberId);
        }
      }
    }
  }
  const readEverything = [...possibleBy.entries()]
    .filter(([id, n]) => n > 0 && readBy.get(id) === n)
    .map(([id]) => id);

  // Showing up
  const neverMissed = club.members
    .map((m) => m.user.id)
    .filter((id) => {
      const eligible = riffs.filter(
        (r) => !r.deadline || (joinedAt.get(id) ?? r.deadline) <= r.deadline
      );
      return (
        eligible.length >= WRAPPED_MIN_RIFFS &&
        eligible.every((r) => r.pieces.some((p) => p.piece.authorId === id))
      );
    });
  const closestCalls: ClubWrapped["showingUp"]["closestCalls"] = [];
  const lateBy = new Map<string, number>();
  for (const r of riffs) {
    if (!r.deadline) continue;
    for (const pr of r.pieces) {
      if (!pr.submittedAt) continue;
      const minutes = Math.floor(
        (r.deadline.getTime() - pr.submittedAt.getTime()) / 60000
      );
      if (minutes < 0) bump(lateBy, pr.piece.authorId);
      else
        closestCalls.push({
          personId: pr.piece.authorId,
          pieceId: pr.piece.id,
          pieceTitle: pr.piece.title || "Untitled",
          minutesToSpare: minutes,
        });
    }
  }
  closestCalls.sort((a, b) => a.minutesToSpare - b.minutesToSpare);
  // Only a real close call counts: under a day to spare
  const realCloseCalls = closestCalls.filter(
    (c) => c.minutesToSpare < CLOSE_CALL_MINUTES
  );

  // Images: covers first, then what's inside the pieces
  const inlineImages = allPieces.flatMap((p) => extractAllImages(p.html));
  const covers = allPieces.map((p) => p.coverImage).filter(Boolean) as string[];
  const images = [...new Set([...covers, ...inlineImages])];

  const soundtrack = [
    ...new Map(
      allPieces.flatMap((p) =>
        spotifyEmbeds(p.html).map(
          (embedUrl) =>
            [
              embedUrl,
              { embedUrl, pieceTitle: p.title, authorId: p.authorId },
            ] as const
        )
      )
    ).values(),
  ];

  const discussed = allPieces
    .map((p) => ({
      ...stripHtml(p),
      comments: pieceComments.get(p.id) ?? 0,
      reactions: pieceReactions.get(p.id) ?? 0,
    }))
    .filter((p) => p.comments + p.reactions > 0)
    .sort((a, b) => b.comments + b.reactions - (a.comments + a.reactions))
    .slice(0, 3);

  // A line one person responded to only makes it if it reads as a whole
  // sentence; anything two or more people responded to always can
  // Lines of the Year: one per writer, their passage the most people
  // responded to. A passage only one person responded to has to read as a
  // whole sentence to win, unless that's all the writer has.
  const isSentence = (text: string) =>
    text.length >= 40 && /^[A-Z"“‘']/.test(text) && /[.!?"”’]$/.test(text);
  const rankLines = (a: LineCandidate, b: LineCandidate) =>
    b.people.size - a.people.size ||
    b.emoji.size - a.emoji.size ||
    sentenceScore(b.text) - sentenceScore(a.text);
  type LineCandidate = typeof lineMap extends Map<string, infer V> ? V : never;
  const linesByWriter = new Map<string, LineCandidate[]>();
  for (const line of lineMap.values()) {
    const writer = pieceById.get(line.pieceId)!.authorId;
    linesByWriter.set(writer, [...(linesByWriter.get(writer) ?? []), line]);
  }
  const lines = [...linesByWriter.values()]
    .map((candidates) => {
      const strong = candidates.filter(
        (l) => l.people.size >= 2 || isSentence(l.text)
      );
      return [...(strong.length ? strong : candidates)].sort(rankLines)[0];
    })
    .sort(rankLines)
    .map((l) => {
      const piece = pieceById.get(l.pieceId)!;
      return {
        text: l.text,
        pieceId: l.pieceId,
        pieceTitle: piece.title,
        coverImage: piece.coverImage,
        authorId: piece.authorId,
        responses: l.people.size,
        reactions: [...l.emoji.entries()]
          .sort((a, b) => b[1] - a[1])
          .map(([e]) => e),
      };
    });

  const topPrompt =
    [...riffSummaries].sort(
      (a, b) =>
        b.wordCount +
        b.responseCount * 50 -
        (a.wordCount + a.responseCount * 50)
    )[0] ?? null;

  // The top three commenters, each with up to three of their comments on
  // other people's pieces: sentence-sized, longest first, from different
  // pieces where possible
  const samplesFor = (personId: string) => {
    const theirs = comments
      .map((c) => ({ c, text: readComment(c.content).text }))
      .filter(({ c, text }) => {
        const author = authorOf(c.pieceId);
        return (
          c.authorId === personId &&
          author &&
          author !== personId &&
          !isReaction(text) &&
          text.length >= 20 &&
          text.length <= 160
        );
      })
      .sort((a, b) => b.text.length - a.text.length);
    const picked: typeof theirs = [];
    const seen = new Set<string>();
    for (const pass of [true, false]) {
      for (const t of theirs) {
        if (picked.length === 3) break;
        if (picked.includes(t) || (pass && seen.has(t.c.pieceId))) continue;
        picked.push(t);
        seen.add(t.c.pieceId);
      }
    }
    return picked.map(({ c, text }) => {
      const piece = pieceById.get(c.pieceId)!;
      return { text, pieceTitle: piece.title, pieceAuthorId: piece.authorId };
    });
  };
  const mostComments = topCounts(commentsBy, 3).map((entry) => ({
    ...entry,
    samples: samplesFor(entry.personId),
  }));

  const lateTotal = [...lateBy.values()].reduce((s, n) => s + n, 0);

  return {
    year,
    club: { id: club.id, name: club.name, bannerImage: club.bannerImage },
    members: club.members.map((m) => ({
      ...people[m.user.id],
      joinedAt: m.joinedAt.toISOString(),
    })),
    totals: {
      riffs: riffs.length,
      pieces: allPieces.length,
      words: allPieces.reduce((s, p) => s + p.wordCount, 0),
      comments: commentTotal,
      reactions: reactionTotal,
      images: images.length,
      reads: done,
    },
    riffs: riffSummaries,
    pieces: allPieces.map(stripHtml),
    mostPieces: topCounts(piecesBy, 3),
    mostWords: topCounts(wordsBy, 3),
    mostComments,
    longestPieces: [...allPieces]
      .sort((a, b) => b.wordCount - a.wordCount)
      .slice(0, 3)
      .map(stripHtml),
    mostDiscussed: discussed,
    lines,
    topPrompt,
    reading: { rate: possible ? done / possible : 0, readEverything },
    pairs: [...pairCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([key, responses]) => {
        const [readerId, authorId] = key.split("|");
        return { readerId, authorId, responses };
      }),
    showingUp: {
      neverMissed,
      closestCalls: realCloseCalls.slice(0, 3),
      late: topCounts(lateBy, 3),
      lateTotal,
    },
    images: images.slice(0, MAX_MOSAIC_IMAGES),
    soundtrack,
    nextRiff: nextRiff
      ? {
          id: nextRiff.id,
          title: getRiffDisplayTitle(nextRiff, revealedCount + 1),
        }
      : null,
    people,
  };
}

// Cheap check for the entry points: which of these clubs have a Wrapped right
// now (enough revealed riffs in this year), with what the Home cards show.
export async function clubsWithWrapped(
  clubIds: string[],
  now: Date = new Date()
): Promise<{
  year: number;
  clubs: { id: string; name: string; bannerImage: string | null }[];
} | null> {
  const year = wrappedYearFor(now);
  if (year === null || clubIds.length === 0) return null;
  const counts = await prisma.riff.groupBy({
    by: ["clubId"],
    where: {
      clubId: { in: clubIds },
      status: { in: ["REVEALED", "COMPLETED"] },
      deadline: { gte: new Date(year, 0, 1), lt: new Date(year + 1, 0, 1) },
    },
    _count: { _all: true },
  });
  const ready = counts
    .filter((c) => c.clubId && c._count._all >= WRAPPED_MIN_RIFFS)
    .map((c) => c.clubId as string);
  if (ready.length === 0) return null;
  const clubs = await prisma.club.findMany({
    where: { id: { in: ready } },
    select: { id: true, name: true, bannerImage: true },
    orderBy: { updatedAt: "desc" },
  });
  return { year, clubs };
}
