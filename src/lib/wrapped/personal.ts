// Personal Wrapped: one writer's year on Riff, across every club and open
// riff they're in. Only they can see it (they share it as a saved image).
//
// What counts as theirs: pieces they submitted to a riff revealed that year
// (the same riffs Club Wrapped counts), plus pieces they published outside a
// riff that year. Nothing still being written, no drafts, no private pieces.
import { prisma } from "@/lib/prisma";
import { isReaction } from "@/lib/reactions";
import { readComment } from "@/lib/comment-mentions";
import { extractAllImages } from "@/lib/extract-first-image";
import { pacificNewYear, wrappedRiffWhere, wrappedYearFor } from "./season";
import { clip, paragraphsOf, topWordsOf } from "./text";
import {
  bump,
  createLineCollector,
  imagesOf,
  rankLines,
  soundtrackOf,
  toWrappedLine,
  toWrappedPerson,
  topCounts,
  topThreadOf,
  type WrappedLine,
  type WrappedPerson,
  type WrappedPiece,
  type WrappedRiff,
  type WrappedThread,
  type WrappedTrack,
} from "./shared";

// Someone needs at least this many of their own pieces in the year
const PERSONAL_MIN_PIECES = 3;
// The images the mosaic and the intro wall cycle through
const MAX_MOSAIC_IMAGES = 150;
// The most covers the Home card cycles through
const CARD_COVERS = 60;
// Lines of the Year in a personal Wrapped, each from a different piece
const PERSONAL_LINES = 3;

const USER_SELECT = {
  id: true,
  name: true,
  firstName: true,
  username: true,
  avatarUrl: true,
} as const;

const PIECE_SELECT = {
  id: true,
  title: true,
  authorId: true,
  coverImage: true,
  wordCount: true,
  readLengthMin: true,
  currentContent: true,
  publishedAt: true,
  createdAt: true,
} as const;

// How someone meets deadlines, from their average gap to them
export type DeadlineStyle = "early" | "ontime" | "close" | "late";

export interface PersonalWrapped {
  year: number;
  me: WrappedPerson;
  totals: {
    riffs: number;
    pieces: number;
    words: number;
    images: number;
  };
  riffs: WrappedRiff[]; // the riffs they turned a piece in to
  pieces: WrappedPiece[]; // their pieces, oldest first
  topWords: { word: string; count: number }[];
  images: string[];
  soundtrack: WrappedTrack[];
  // Their average gap to the deadline over every riff piece, in minutes:
  // negative is early. Null with no riff pieces.
  deadline: {
    averageMinutes: number;
    style: DeadlineStyle;
    count: number;
  } | null;
  // Pieces they could read (in their clubs' and riffs' revealed riffs, not
  // their own) and how many of those they did
  reading: { read: number; possible: number };
  // What they left on other people's pieces that year
  responded: {
    comments: number;
    reactions: number;
    topReaction: string | null; // the emoji they used most
    pieces: number; // different pieces they responded to
    // The writers they responded to, most first, with how often
    writers: { personId: string; count: number }[];
    // The pieces they responded to most (comments and reactions), most first
    topPieces: (WrappedPiece & { count: number })[];
    // A few of their comments: sentence-sized, from different pieces,
    // conversation starters first
    samples: {
      text: string;
      pieceTitle: string;
      pieceAuthorId: string;
      replies: number;
    }[];
  };
  // Who responded to their writing most, with comments and reactions
  readers: { personId: string; count: number }[];
  responsesReceived: number;
  mostDiscussed:
    | (WrappedPiece & {
        responderIds: string[];
        comments: number;
        reactions: number;
        topThread: WrappedThread | null;
      })
    | null;
  lines: WrappedLine[]; // up to three, from different pieces
  // How long a piece takes: from starting the draft to first turning it in
  // or publishing it, in minutes. Typical is the middle one, so one piece
  // that sat for months doesn't skew it. Null with too few pieces.
  process: {
    typicalMinutes: number;
    quickest: { pieceId: string; title: string; minutes: number };
    slowest: { pieceId: string; title: string; minutes: number };
  } | null;
  // Drafts started that year, and how many of those were turned in to a riff
  // or published
  drafts: { started: number; finished: number };
  people: Record<string, WrappedPerson>;
}

// Someone needs this many finished pieces to show how long pieces take
const PROCESS_MIN_PIECES = 3;

// On average: a week or more early is early, two days to a week is on time,
// under two days is close, and after the deadline is late
const DAY = 24 * 60;
export function deadlineStyleOf(averageMinutes: number): DeadlineStyle {
  if (averageMinutes <= -7 * DAY) return "early";
  if (averageMinutes <= -2 * DAY) return "ontime";
  if (averageMinutes <= 0) return "close";
  return "late";
}

// The year's pieces someone wrote: riff submissions (riffs revealed that
// year) and riff-less pieces published that year. One definition, so the Home
// card and the story agree on who qualifies.
function myRiffPiecesWhere(userId: string, year: number) {
  return {
    submittedAt: { not: null },
    piece: { authorId: userId },
    riff: wrappedRiffWhere(year),
  };
}
function myPublishedWhere(userId: string, year: number) {
  return {
    authorId: userId,
    publishedAt: { gte: pacificNewYear(year), lt: pacificNewYear(year + 1) },
  };
}

// Returns null when it isn't Wrapped season or they wrote too little that
// year. Only ever called for the signed-in person themselves.
export async function getPersonalWrapped(
  userId: string,
  now: Date = new Date()
): Promise<PersonalWrapped | null> {
  const year = wrappedYearFor(now);
  if (year === null) return null;
  const counted = wrappedRiffWhere(year);
  const yearStart = pacificNewYear(year);
  const yearEnd = pacificNewYear(year + 1);

  const [me, riffEntries, published, memberships, participations, started] =
    await Promise.all([
      prisma.user.findUnique({ where: { id: userId }, select: USER_SELECT }),
      prisma.pieceRiff.findMany({
        where: myRiffPiecesWhere(userId, year),
        select: {
          submittedAt: true,
          piece: { select: PIECE_SELECT },
          riff: {
            select: {
              id: true,
              title: true,
              prompt: true,
              deadline: true,
              volumeNumber: true,
              pieces: {
                where: { submittedAt: { not: null } },
                select: {
                  piece: {
                    select: {
                      id: true,
                      title: true,
                      coverImage: true,
                      wordCount: true,
                    },
                  },
                },
              },
            },
          },
        },
        orderBy: { riff: { deadline: "asc" } },
      }),
      prisma.piece.findMany({
        where: myPublishedWhere(userId, year),
        select: PIECE_SELECT,
        orderBy: { publishedAt: "asc" },
      }),
      prisma.clubMember.findMany({
        where: { userId, club: { isArchived: false } },
        select: { clubId: true, joinedAt: true },
      }),
      prisma.riffParticipant.findMany({
        where: { userId },
        select: { riffId: true },
      }),
      // Every draft started that year, finished or not
      prisma.piece.findMany({
        where: { authorId: userId, createdAt: { gte: yearStart, lt: yearEnd } },
        select: {
          publishedAt: true,
          riffs: {
            where: { submittedAt: { not: null } },
            select: { id: true },
            take: 1,
          },
        },
      }),
    ]);
  if (!me) return null;

  // Their pieces, once each: riff pieces in deadline order, then published
  const pieceById = new Map<string, WrappedPiece>();
  const htmlById = new Map<string, string>();
  const addPiece = (p: (typeof published)[0]) => {
    if (pieceById.has(p.id)) return;
    pieceById.set(p.id, {
      id: p.id,
      title: p.title || "Untitled",
      authorId: p.authorId,
      coverImage: p.coverImage,
      wordCount: p.wordCount,
      readMinutes: p.readLengthMin,
    });
    htmlById.set(p.id, p.currentContent);
  };
  riffEntries.forEach((e) => addPiece(e.piece));
  published.forEach(addPiece);
  const pieces = [...pieceById.values()];
  if (pieces.length < PERSONAL_MIN_PIECES) return null;

  // How long each piece took: from starting the draft to the first time it
  // was turned in (or published, for a piece outside any riff)
  const startedAt = new Map<string, Date>();
  const finishedAt = new Map<string, Date>();
  const finish = (id: string, at: Date | null) => {
    if (!at) return;
    const was = finishedAt.get(id);
    if (!was || at < was) finishedAt.set(id, at);
  };
  riffEntries.forEach((e) => {
    startedAt.set(e.piece.id, e.piece.createdAt);
    finish(e.piece.id, e.submittedAt);
  });
  published.forEach((p) => {
    startedAt.set(p.id, p.createdAt);
    finish(p.id, p.publishedAt);
  });
  const timed = pieces
    .filter((p) => finishedAt.has(p.id) && startedAt.has(p.id))
    .map((p) => ({
      pieceId: p.id,
      title: p.title,
      minutes: Math.max(
        0,
        Math.round(
          (finishedAt.get(p.id)!.getTime() - startedAt.get(p.id)!.getTime()) /
            60000
        )
      ),
    }))
    .sort((a, b) => a.minutes - b.minutes);
  // When most pieces were turned in within an hour of starting the draft,
  // they were written somewhere else and pasted in, so the time says nothing
  // about how they wrote: no slide
  const typicalMinutes = timed.length
    ? timed[Math.floor((timed.length - 1) / 2)].minutes
    : 0;
  const process =
    timed.length >= PROCESS_MIN_PIECES && typicalMinutes >= 60
      ? {
          typicalMinutes,
          quickest: timed[0],
          slowest: timed[timed.length - 1],
        }
      : null;
  const pieceIds = pieces.map((p) => p.id);

  // Riffs they turned a piece in to, once each, as reveal cards
  const riffById = new Map<string, WrappedRiff>();
  for (const { riff } of riffEntries) {
    if (riffById.has(riff.id)) continue;
    const own = riff.pieces.map((p) => p.piece);
    riffById.set(riff.id, {
      id: riff.id,
      rawTitle: riff.title,
      volumeNumber: riff.volumeNumber,
      covers: own.map((p) => ({
        id: p.id,
        title: p.title || "Untitled",
        coverImage: p.coverImage,
        wordCount: p.wordCount,
      })),
      prompt: riff.prompt,
      deadline: riff.deadline?.toISOString() ?? null,
      pieceCount: own.length,
      wordCount: own.reduce((s, p) => s + p.wordCount, 0),
      responseCount: 0,
    });
  }

  // Deadlines: the average gap between turning a piece in and its riff's
  // deadline (one per piece and riff)
  const gaps = riffEntries
    .filter((e) => e.submittedAt && e.riff.deadline)
    .map(
      (e) => (e.submittedAt!.getTime() - e.riff.deadline!.getTime()) / 60000
    );
  const averageMinutes = gaps.length
    ? Math.round(gaps.reduce((s, g) => s + g, 0) / gaps.length)
    : null;

  // Reading: revealed riffs that year in their clubs (if they'd joined by the
  // deadline) or that they took part in
  const joinedClub = new Map(memberships.map((m) => [m.clubId, m.joinedAt]));
  const inRiff = new Set(participations.map((p) => p.riffId));

  const [receivedComments, leftComments, readableRiffs, reads] =
    await Promise.all([
      // Responses to their pieces, by anyone else
      prisma.comment.findMany({
        where: { pieceId: { in: pieceIds }, authorId: { not: userId } },
        select: {
          id: true,
          content: true,
          pieceId: true,
          authorId: true,
          parentId: true,
          selectedText: true,
          selectionStart: true,
          author: { select: USER_SELECT },
        },
      }),
      // What they left on other people's pieces that year
      prisma.comment.findMany({
        where: {
          authorId: userId,
          createdAt: { gte: yearStart, lt: yearEnd },
          piece: { authorId: { not: userId } },
        },
        select: {
          content: true,
          pieceId: true,
          piece: {
            select: {
              title: true,
              coverImage: true,
              wordCount: true,
              readLengthMin: true,
              author: { select: USER_SELECT },
            },
          },
          _count: { select: { replies: true } },
        },
      }),
      prisma.riff.findMany({
        where: {
          ...counted,
          OR: [
            { clubId: { in: [...joinedClub.keys()] } },
            { id: { in: [...inRiff] } },
          ],
        },
        select: {
          id: true,
          clubId: true,
          deadline: true,
          pieces: {
            where: {
              submittedAt: { not: null },
              piece: { authorId: { not: userId } },
            },
            select: { pieceId: true },
          },
        },
      }),
      prisma.pieceRead.findMany({
        where: { userId, riff: counted },
        select: { pieceId: true },
      }),
    ]);

  // Everyone who appears
  const people: Record<string, WrappedPerson> = {
    [me.id]: toWrappedPerson(me),
  };
  receivedComments.forEach((c) => {
    people[c.author.id] ??= toWrappedPerson(c.author);
  });

  const readSet = new Set(reads.map((r) => r.pieceId));
  const readable = new Set<string>();
  for (const r of readableRiffs) {
    const joined = r.clubId ? joinedClub.get(r.clubId) : undefined;
    const canRead =
      inRiff.has(r.id) || (joined && (!r.deadline || joined <= r.deadline));
    if (!canRead) continue;
    r.pieces.forEach((p) => readable.add(p.pieceId));
  }
  const read = [...readable].filter((id) => readSet.has(id)).length;

  // What they left
  const myEmoji = new Map<string, number>();
  const writerCounts = new Map<string, number>();
  const pieceCounts = new Map<string, number>();
  const respondedPiece = new Map<string, WrappedPiece>();
  const respondedPieces = new Set<string>();
  const written: {
    text: string;
    pieceId: string;
    pieceTitle: string;
    pieceAuthorId: string;
    replies: number;
  }[] = [];
  let leftCommentCount = 0;
  let leftReactionCount = 0;
  for (const c of leftComments) {
    const writer = c.piece.author;
    people[writer.id] ??= toWrappedPerson(writer);
    bump(writerCounts, writer.id);
    bump(pieceCounts, c.pieceId);
    respondedPieces.add(c.pieceId);
    respondedPiece.set(c.pieceId, {
      id: c.pieceId,
      title: c.piece.title || "Untitled",
      authorId: writer.id,
      coverImage: c.piece.coverImage,
      wordCount: c.piece.wordCount,
      readMinutes: c.piece.readLengthMin,
    });
    if (isReaction(c.content)) {
      leftReactionCount++;
      bump(myEmoji, c.content.trim());
      continue;
    }
    leftCommentCount++;
    written.push({
      text: readComment(c.content).text,
      pieceId: c.pieceId,
      pieceTitle: c.piece.title || "Untitled",
      pieceAuthorId: writer.id,
      replies: c._count.replies,
    });
  }
  // Up to three of their comments: sentence-sized, the ones that started a
  // conversation first (then longer), each on a different writer's piece
  // where possible (then a different piece, then any)
  const candidates = written
    .filter((c) => c.text.length >= 20 && c.text.length <= 160)
    .sort((a, b) => b.replies - a.replies || b.text.length - a.text.length);
  const samples: typeof written = [];
  const sampleWriters = new Set<string>();
  const samplePieces = new Set<string>();
  for (const pass of ["writer", "piece", "any"] as const) {
    for (const c of candidates) {
      if (samples.length === 3) break;
      if (samples.includes(c)) continue;
      if (pass === "writer" && sampleWriters.has(c.pieceAuthorId)) continue;
      if (pass !== "any" && samplePieces.has(c.pieceId)) continue;
      samples.push(c);
      sampleWriters.add(c.pieceAuthorId);
      samplePieces.add(c.pieceId);
    }
  }

  const topReaction =
    [...myEmoji.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

  // What their pieces drew
  const paragraphsByPiece = new Map(
    pieces.map((p) => [p.id, paragraphsOf(htmlById.get(p.id)!)])
  );
  const lineCollector = createLineCollector(paragraphsByPiece);
  const readerCounts = new Map<string, number>();
  const pieceResponders = new Map<string, Set<string>>();
  const pieceComments = new Map<string, number>();
  const pieceReactions = new Map<string, number>();
  const replyCounts = new Map<string, number>();
  const writtenByPiece = new Map<
    string,
    { c: (typeof receivedComments)[0]; text: string }[]
  >();
  for (const c of receivedComments) {
    const reaction = isReaction(c.content);
    bump(readerCounts, c.authorId);
    bump(reaction ? pieceReactions : pieceComments, c.pieceId);
    if (c.parentId) bump(replyCounts, c.parentId);
    const responders = pieceResponders.get(c.pieceId) ?? new Set<string>();
    responders.add(c.authorId);
    pieceResponders.set(c.pieceId, responders);
    lineCollector.add(c, reaction);
    if (!reaction) {
      writtenByPiece.set(c.pieceId, [
        ...(writtenByPiece.get(c.pieceId) ?? []),
        { c, text: readComment(c.content).text },
      ]);
    }
  }

  // Their most discussed piece: the one the most different people
  // responded to (comments and reactions break ties)
  const discussed = pieces
    .map((p) => ({
      ...p,
      responderIds: [...(pieceResponders.get(p.id) ?? [])],
      comments: pieceComments.get(p.id) ?? 0,
      reactions: pieceReactions.get(p.id) ?? 0,
    }))
    .filter((p) => p.responderIds.length > 0)
    .sort(
      (a, b) =>
        b.responderIds.length - a.responderIds.length ||
        b.comments + b.reactions - (a.comments + a.reactions)
    )[0];

  // Lines of the Year: their best passage from each piece, the top three
  const bestByPiece = new Map<
    string,
    ReturnType<typeof lineCollector.candidates>[0]
  >();
  for (const line of lineCollector.candidates()) {
    const best = bestByPiece.get(line.pieceId);
    if (!best || rankLines(line, best) < 0) bestByPiece.set(line.pieceId, line);
  }
  const lines = [...bestByPiece.values()]
    .sort(rankLines)
    .slice(0, PERSONAL_LINES)
    .map((l) => toWrappedLine(l, pieceById.get(l.pieceId)!));

  const images = imagesOf(pieces, htmlById);

  return {
    year,
    me: people[me.id],
    totals: {
      riffs: riffById.size,
      pieces: pieces.length,
      words: pieces.reduce((s, p) => s + p.wordCount, 0),
      images: images.length,
    },
    riffs: [...riffById.values()],
    pieces,
    topWords: topWordsOf(paragraphsByPiece),
    images: images.slice(0, MAX_MOSAIC_IMAGES),
    soundtrack: await soundtrackOf(pieces, htmlById),
    deadline:
      averageMinutes === null
        ? null
        : {
            averageMinutes,
            style: deadlineStyleOf(averageMinutes),
            count: gaps.length,
          },
    reading: { read, possible: readable.size },
    responded: {
      comments: leftCommentCount,
      reactions: leftReactionCount,
      topReaction,
      pieces: respondedPieces.size,
      writers: topCounts(writerCounts, Infinity),
      topPieces: topCounts(pieceCounts, 3).map(
        ({ personId: pieceId, count }) => ({
          ...respondedPiece.get(pieceId)!,
          count,
        })
      ),
      samples: samples.map((c) => ({
        text: c.text,
        pieceTitle: c.pieceTitle,
        pieceAuthorId: c.pieceAuthorId,
        replies: c.replies,
      })),
    },
    readers: topCounts(readerCounts, 3),
    responsesReceived: receivedComments.length,
    mostDiscussed: discussed
      ? {
          ...discussed,
          topThread: topThreadOf(
            writtenByPiece.get(discussed.id) ?? [],
            userId,
            replyCounts
          ),
        }
      : null,
    lines,
    process,
    drafts: {
      started: started.length,
      finished: started.filter((p) => p.publishedAt || p.riffs.length > 0)
        .length,
    },
    people,
  };
}

// Home's check: whether this person has a Wrapped right now, with the
// images its card shows (covers first, then images inside their pieces, as
// the story shows them). Light: their own pieces only.
export async function personalWrappedCard(
  userId: string,
  now: Date = new Date()
): Promise<{
  year: number;
  firstName: string; // for the card's "By …"
  covers: string[];
  // Each piece's opening line, with its cover to show behind it
  openings: { text: string; cover: string | null }[];
} | null> {
  const year = wrappedYearFor(now);
  if (year === null) return null;
  const select = { id: true, coverImage: true, currentContent: true } as const;
  const [me, riffPieces, published] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: USER_SELECT }),
    prisma.pieceRiff.findMany({
      where: myRiffPiecesWhere(userId, year),
      select: { piece: { select } },
      orderBy: { riff: { deadline: "asc" } },
    }),
    prisma.piece.findMany({
      where: myPublishedWhere(userId, year),
      select,
      orderBy: { publishedAt: "asc" },
    }),
  ]);
  const byId = new Map<string, (typeof published)[0]>();
  riffPieces.forEach(({ piece }) => byId.set(piece.id, piece));
  published.forEach((p) => byId.set(p.id, p));
  if (!me || byId.size < PERSONAL_MIN_PIECES) return null;
  const pieces = [...byId.values()];
  const covers = pieces.map((p) => p.coverImage).filter(Boolean) as string[];
  const inline = pieces.flatMap((p) => extractAllImages(p.currentContent));
  return {
    year,
    firstName: toWrappedPerson(me).name,
    covers: [...new Set([...covers, ...inline])].slice(0, CARD_COVERS),
    openings: pieces.flatMap((p) => {
      const text = openingOf(p.currentContent);
      return text ? [{ text, cover: p.coverImage }] : [];
    }),
  };
}

// The longest an opening line on the Home card gets: about three lines on
// desktop (the card trims it to 90 on phones)
const OPENING_MAX = 150;

// An opening needs this many words, so headings like "Chapter 1" or "Intro"
// are skipped for the writing under them
const OPENING_MIN_WORDS = 4;
const wordCount = (text: string) => text.split(" ").filter(Boolean).length;

// A piece's opening: the first sentence of its first real paragraph (one
// with a few words), or as much of that paragraph as fits when its first
// sentence is very short. Null for a piece with no such paragraph.
function openingOf(html: string): string | null {
  const first = paragraphsOf(html)
    .map((p) => p.text.replace(/\s+/g, " ").trim())
    .find((t) => wordCount(t) >= OPENING_MIN_WORDS);
  if (!first) return null;
  const sentence = first.match(/^.+?[.!?](?=\s|$)/)?.[0] ?? first;
  return clip(
    wordCount(sentence) >= OPENING_MIN_WORDS ? sentence : first,
    OPENING_MAX
  );
}
