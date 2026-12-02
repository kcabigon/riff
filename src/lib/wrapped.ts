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
import { DomUtils, parseDocument } from "htmlparser2";
import type { Prisma } from "@prisma/client";

// A club needs at least this many revealed riffs in the year to get one
const WRAPPED_MIN_RIFFS = 3;

// The images the mosaic and the intro wall cycle through (at a swap every
// half second or so, nobody sees past this many)
const MAX_MOSAIC_IMAGES = 150;

// Wrapped shows from December 1 through January 1 and covers the calendar
// year that's ending. Outside production it's always on, for building it.
// Riff's dates are Pacific time, so the season and the year are too (servers
// run in UTC, where a Dec 31 evening deadline is already January)
const PACIFIC = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Los_Angeles",
  year: "numeric",
  month: "numeric",
  day: "numeric",
});

function wrappedYearFor(now: Date = new Date()): number | null {
  const parts = PACIFIC.formatToParts(now);
  const year = Number(parts.find((p) => p.type === "year")!.value);
  const month = Number(parts.find((p) => p.type === "month")!.value); // 1–12
  const day = Number(parts.find((p) => p.type === "day")!.value);
  if (month === 12) return year;
  if (month === 1 && day === 1) return year - 1;
  if (!isProduction()) return year;
  return null;
}

// Midnight on January 1 in Pacific time (always PST, UTC−8, in January)
const pacificNewYear = (year: number) => new Date(Date.UTC(year, 0, 1, 8));

// The riffs a year's Wrapped counts: revealed (or completed), with their
// deadline in that year. One definition, so Home's card and the story can
// never disagree about which clubs qualify.
function wrappedRiffWhere(year: number): Prisma.RiffWhereInput {
  return {
    status: { in: ["REVEALED", "COMPLETED"] },
    deadline: { gte: pacificNewYear(year), lt: pacificNewYear(year + 1) },
  };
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
  readMinutes: number;
}

export interface WrappedRiff {
  id: string;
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
  members: WrappedPerson[];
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
  mostWords: { personId: string; count: number }[];
  // The words the club used most across every piece, most first (only words
  // that turned up in at least two pieces, so one piece can't dominate)
  topWords: { word: string; count: number }[];
  // Who left the most comments (reactions don't count), each with a few of
  // their comments to show
  mostComments: {
    personId: string;
    count: number;
    samples: { text: string; pieceTitle: string; pieceAuthorId: string }[];
  }[];
  longestPieces: WrappedPiece[];
  mostDiscussed: (WrappedPiece & {
    responderIds: string[]; // different people who commented or reacted
    comments: number;
    reactions: number;
    // The comment that started its biggest conversation
    topThread: { text: string; authorId: string; replies: number } | null;
  })[];
  // The passages people responded to most
  lines: {
    text: string; // the whole paragraph
    // The part readers highlighted most, as offsets into text
    highlight: { start: number; end: number };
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
  // Better late than never: who turned pieces in after the deadline, most
  // first, and each late piece, latest first
  late: {
    people: { personId: string; count: number }[];
    pieces: { pieceId: string; personId: string; minutesLate: number }[];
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

// A piece's paragraphs (and headings and list items) as plain text, each
// with where it starts in the piece's whole text: the same text the reader's
// highlight offsets count through
interface Paragraph {
  text: string;
  offset: number;
}
const BLOCKS = new Set(["p", "h1", "h2", "h3", "h4", "h5", "h6", "li"]);
function paragraphsOf(html: string): Paragraph[] {
  const doc = parseDocument(html, { decodeEntities: true });
  const fullText = DomUtils.textContent(doc);
  const blocks = DomUtils.findAll(
    (el) =>
      BLOCKS.has(el.name) &&
      // a list item holding paragraphs counts through those instead
      !DomUtils.findOne((child) => BLOCKS.has(child.name), el.children, true),
    doc.children
  );
  const paragraphs: Paragraph[] = [];
  let cursor = 0;
  for (const block of blocks) {
    const text = DomUtils.textContent(block);
    if (!text.trim()) continue;
    const offset = fullText.indexOf(text, cursor);
    if (offset < 0) continue;
    cursor = offset + text.length;
    paragraphs.push({ text, offset });
  }
  return paragraphs;
}

// The paragraph holding a highlight: where its text appears, closest to where
// the reader's highlight said it started (a phrase can repeat in a piece)
function findParagraph(
  paragraphs: Paragraph[],
  selected: string,
  selectionStart: number | null
): { paragraph: Paragraph; index: number; at: number } | null {
  let best: { paragraph: Paragraph; index: number; at: number } | null = null;
  let bestDistance = Infinity;
  paragraphs.forEach((paragraph, index) => {
    let at = paragraph.text.indexOf(selected);
    while (at >= 0) {
      const distance =
        selectionStart === null
          ? 0
          : Math.abs(paragraph.offset + at - selectionStart);
      if (distance < bestDistance) {
        best = { paragraph, index, at };
        bestDistance = distance;
      }
      at = paragraph.text.indexOf(selected, at + 1);
    }
  });
  return best;
}

// Shortens to about max characters at a word boundary, with an ellipsis
function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max).replace(/\s+\S*$/, "")}…`;
}

// Everyday words that would crowd out the interesting ones
const STOP_WORDS = new Set(
  (
    "a about above after again against all almost also although am an and any " +
    "are around as at back be because been before being below between both but " +
    "by came can could did do does doing done down during each even ever every " +
    "few for from further get gets getting go goes going gone got had has have " +
    "having he her here hers herself him himself his how however i if in into is " +
    "it its itself just know knew like made make makes many may me might more most " +
    "much must my myself never new no nor not now of off often on once one only or " +
    "other our ours ourselves out over own really said same say says see seemed " +
    "she should since so some something still such than that the their theirs " +
    "them themselves then there these they thing things this those though through " +
    "to too took under until up upon us very was way we well went were what when " +
    "where which while who whom whose why will with without would yet you your " +
    "yours yourself yourselves im ive id ill youre youve dont didnt doesnt isnt " +
    "wasnt arent werent cant couldnt wouldnt shouldnt wont thats theres whats " +
    "lets let theyre weve wed two three first last gotten time times year " +
    "day hour minute week month high low full right left place always " +
    "everything anything nothing feel felt long big little good great best " +
    "better specific provides another next around away bit lot lots part " +
    "kind sure maybe yes yeah ever whole enough end start started across " +
    "come comes coming"
  ).split(" ")
);

function topWordsOf(
  paragraphsByPiece: Map<string, Paragraph[]>
): { word: string; count: number }[] {
  const counts = new Map<string, number>();
  const piecesWith = new Map<string, Set<string>>();
  for (const [pieceId, paragraphs] of paragraphsByPiece) {
    const text = paragraphs
      .map((p) => p.text)
      .join(" ")
      .toLowerCase()
      .replace(/[’‘]/g, "'");
    for (const raw of text.match(/[a-z][a-z']*[a-z]/g) ?? []) {
      // "dad's" counts as "dad"; "don't" becomes "dont" (a stop word)
      const word = raw.replace(/'s$/, "").replace(/'/g, "");
      if (
        word.length < 3 ||
        STOP_WORDS.has(word) ||
        (word.endsWith("s") && STOP_WORDS.has(word.slice(0, -1)))
      )
        continue;
      counts.set(word, (counts.get(word) ?? 0) + 1);
      const seen = piecesWith.get(word) ?? new Set<string>();
      seen.add(pieceId);
      piecesWith.set(word, seen);
    }
  }
  // A word and its plural count together, shown in whichever form the club
  // used more ("kids" over "kid", "Dodgers" over "Dodger")
  const shown = new Map<string, string>();
  for (const [word, n] of [...counts.entries()]) {
    const singular = word.endsWith("s") ? word.slice(0, -1) : null;
    if (singular && counts.has(singular)) {
      const singularCount = counts.get(singular)!;
      shown.set(singular, n > singularCount ? word : singular);
      counts.set(singular, singularCount + n);
      counts.delete(word);
      const into = piecesWith.get(singular)!;
      piecesWith.get(word)?.forEach((id) => into.add(id));
    }
  }
  return [...counts.entries()]
    .filter(
      ([word]) =>
        !STOP_WORDS.has(word) && (piecesWith.get(word)?.size ?? 0) >= 2
    )
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 25)
    .map(([word, count]) => ({ word: shown.get(word) ?? word, count }));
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
  const counted = { clubId, ...wrappedRiffWhere(year) };

  // One round trip: nothing here depends on another query's result. A
  // non-member or a club without enough riffs costs a wasted fetch, which is
  // rare; everyone else saves two round trips.
  const [club, riffs, comments, reads, nextRiff, revealedCount] =
    await Promise.all([
      prisma.club.findFirst({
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
      }),
      prisma.riff.findMany({
        where: counted,
        select: {
          id: true,
          title: true,
          prompt: true,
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
                  readLengthMin: true,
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
      }),
      prisma.comment.findMany({
        where: { riff: counted },
        select: {
          id: true,
          content: true,
          pieceId: true,
          riffId: true,
          authorId: true,
          parentId: true,
          selectedText: true,
          selectionStart: true,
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
      }),
      prisma.pieceRead.findMany({
        where: { riff: counted },
        select: { userId: true, pieceId: true },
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
  if (!club || riffs.length < WRAPPED_MIN_RIFFS) return null;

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
  // Commenters too: a friend of a writer, or someone who has since left the
  // club, can still top Most comments or Who read whom
  comments.forEach((c) => addPerson(c.author));

  // Pieces, once each, in riff order. Their HTML is kept apart, since only
  // the server reads it.
  const pieceById = new Map<string, WrappedPiece>();
  const htmlById = new Map<string, string>();
  const deadlineOf = new Map<string, Date | null>();
  for (const r of riffs) {
    for (const { piece } of r.pieces) {
      if (pieceById.has(piece.id)) continue;
      pieceById.set(piece.id, {
        id: piece.id,
        title: piece.title || "Untitled",
        authorId: piece.authorId,
        coverImage: piece.coverImage,
        wordCount: piece.wordCount,
        readMinutes: piece.readLengthMin,
      });
      htmlById.set(piece.id, piece.currentContent);
      deadlineOf.set(piece.id, r.deadline);
    }
  }
  const allPieces = [...pieceById.values()];
  // Each piece's HTML is parsed once and shared by Lines of the Year and the
  // word cloud
  const paragraphsByPiece = new Map(
    allPieces.map((p) => [p.id, paragraphsOf(htmlById.get(p.id)!)])
  );

  // Responses: only those on the year's pieces, by someone other than the author
  const authorOf = (pieceId: string) => pieceById.get(pieceId)?.authorId;
  const pieceComments = new Map<string, number>();
  const pieceReactions = new Map<string, number>();
  const riffResponses = new Map<string, number>();
  const pairCounts = new Map<string, number>();
  // Lines of the Year are paragraphs: every highlight is placed in the
  // paragraph that holds it, so different highlights of the same paragraph
  // add up. A highlight that can't be found (the piece changed since) stands
  // on its own.
  const lineMap = new Map<
    string,
    {
      text: string;
      pieceId: string;
      people: Set<string>;
      emoji: Map<string, number>;
      highlights: Map<string, { start: number; end: number; count: number }>;
    }
  >();
  const pieceResponders = new Map<string, Set<string>>();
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
      // Writers replying on their own pieces don't count toward Most
      // comments (their samples are from other people's pieces too)
      if (c.authorId !== author) bump(commentsBy, c.authorId);
    }
    if (c.riffId) bump(riffResponses, c.riffId);
    if (c.authorId === author) continue;
    bump(pairCounts, `${c.authorId}|${author}`);
    const responders = pieceResponders.get(c.pieceId) ?? new Set<string>();
    responders.add(c.authorId);
    pieceResponders.set(c.pieceId, responders);
    const selected = c.selectedText?.trim();
    if (!c.parentId && selected && selected !== "[Image]") {
      const found = findParagraph(
        paragraphsByPiece.get(c.pieceId) ?? [],
        selected,
        c.selectionStart
      );
      const text = found ? found.paragraph.text : selected;
      if (text.length >= 25) {
        const key = found
          ? `${c.pieceId}|p${found.index}`
          : `${c.pieceId}|${selected}`;
        const line = lineMap.get(key) ?? {
          text,
          pieceId: c.pieceId,
          people: new Set<string>(),
          emoji: new Map<string, number>(),
          highlights: new Map(),
        };
        line.people.add(c.authorId);
        if (reaction) bump(line.emoji, c.content.trim());
        const at = found ? found.at : 0;
        const spot = line.highlights.get(selected) ?? {
          start: at,
          end: at + selected.length,
          count: 0,
        };
        spot.count++;
        line.highlights.set(selected, spot);
        lineMap.set(key, line);
      }
    }
  }

  // Writing volume
  const wordsBy = new Map<string, number>();
  for (const p of allPieces) bump(wordsBy, p.authorId, p.wordCount);

  const riffSummaries: WrappedRiff[] = riffs.map((r) => {
    const own = r.pieces.map((p) => p.piece);
    return {
      id: r.id,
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
  for (const piece of allPieces) {
    const deadline = deadlineOf.get(piece.id);
    for (const [memberId, joined] of joinedAt) {
      if (memberId === piece.authorId) continue;
      if (deadline && joined > deadline) continue;
      possible++;
      bump(possibleBy, memberId);
      if (readSet.has(`${memberId}|${piece.id}`)) {
        done++;
        bump(readBy, memberId);
      }
    }
  }
  const readEverything = [...possibleBy.entries()]
    .filter(([id, n]) => n > 0 && readBy.get(id) === n)
    .map(([id]) => id);

  // Better late than never: pieces turned in after their riff's deadline
  const lateBy = new Map<string, number>();
  const latePieces: ClubWrapped["late"]["pieces"] = [];
  const lateSeen = new Set<string>();
  for (const r of riffs) {
    if (!r.deadline) continue;
    for (const pr of r.pieces) {
      if (!pr.submittedAt || lateSeen.has(pr.piece.id)) continue;
      const minutesLate = Math.floor(
        (pr.submittedAt.getTime() - r.deadline.getTime()) / 60000
      );
      if (minutesLate <= 0) continue;
      lateSeen.add(pr.piece.id);
      bump(lateBy, pr.piece.authorId);
      latePieces.push({
        pieceId: pr.piece.id,
        personId: pr.piece.authorId,
        minutesLate,
      });
    }
  }
  latePieces.sort((a, b) => b.minutesLate - a.minutesLate);

  // Images: covers first, then what's inside the pieces
  const inlineImages = allPieces.flatMap((p) =>
    extractAllImages(htmlById.get(p.id)!)
  );
  const covers = allPieces.map((p) => p.coverImage).filter(Boolean) as string[];
  const images = [...new Set([...covers, ...inlineImages])];

  const soundtrack = [
    ...new Map(
      allPieces.flatMap((p) =>
        spotifyEmbeds(htmlById.get(p.id)!).map(
          (embedUrl) =>
            [
              embedUrl,
              { embedUrl, pieceTitle: p.title, authorId: p.authorId },
            ] as const
        )
      )
    ).values(),
  ];

  // Written comments (not reactions) with their text read once, grouped by
  // piece and by author for the threads and the commenter samples below
  const replyCounts = new Map<string, number>();
  const writtenByPiece = new Map<
    string,
    { c: (typeof comments)[0]; text: string }[]
  >();
  const writtenByAuthor = new Map<
    string,
    { c: (typeof comments)[0]; text: string }[]
  >();
  for (const c of comments) {
    if (c.parentId) bump(replyCounts, c.parentId);
    if (!authorOf(c.pieceId) || isReaction(c.content)) continue;
    const entry = { c, text: readComment(c.content).text };
    writtenByPiece.set(c.pieceId, [
      ...(writtenByPiece.get(c.pieceId) ?? []),
      entry,
    ]);
    writtenByAuthor.set(c.authorId, [
      ...(writtenByAuthor.get(c.authorId) ?? []),
      entry,
    ]);
  }

  // A piece's biggest conversation: the top-level comment (by someone other
  // than the writer) with the most replies, longer first on a tie
  const topThreadOf = (pieceId: string) => {
    const writer = authorOf(pieceId);
    const best = (writtenByPiece.get(pieceId) ?? [])
      .filter(({ c }) => !c.parentId && c.authorId !== writer)
      .map(({ c, text }) => ({
        c,
        text,
        replies: replyCounts.get(c.id) ?? 0,
      }))
      .filter((t) => t.text.length >= 12)
      .sort(
        (a, b) => b.replies - a.replies || b.text.length - a.text.length
      )[0];
    if (!best) return null;
    return {
      text: clip(best.text, 200),
      authorId: best.c.authorId,
      replies: best.replies,
    };
  };

  const discussed = allPieces
    .map((p) => ({
      ...p,
      responderIds: [...(pieceResponders.get(p.id) ?? [])],
      comments: pieceComments.get(p.id) ?? 0,
      reactions: pieceReactions.get(p.id) ?? 0,
    }))
    .filter((p) => p.responderIds.length > 0)
    // How many people a piece reached, not how long one thread ran; the
    // number of comments and reactions only breaks ties
    .sort(
      (a, b) =>
        b.responderIds.length - a.responderIds.length ||
        b.comments + b.reactions - (a.comments + a.reactions)
    )
    .slice(0, 3)
    .map((p) => ({ ...p, topThread: topThreadOf(p.id) }));

  // Lines of the Year: one per writer, the paragraph the most different
  // people responded to (more kinds of reaction, then more highlights, break
  // ties)
  type LineCandidate = typeof lineMap extends Map<string, infer V> ? V : never;
  const highlightCount = (l: LineCandidate) =>
    [...l.highlights.values()].reduce((n, h) => n + h.count, 0);
  const rankLines = (a: LineCandidate, b: LineCandidate) =>
    b.people.size - a.people.size ||
    b.emoji.size - a.emoji.size ||
    highlightCount(b) - highlightCount(a);
  const linesByWriter = new Map<string, LineCandidate[]>();
  for (const line of lineMap.values()) {
    const writer = pieceById.get(line.pieceId)!.authorId;
    const theirs = linesByWriter.get(writer) ?? [];
    theirs.push(line);
    linesByWriter.set(writer, theirs);
  }
  const lines = [...linesByWriter.values()]
    .map((candidates) => [...candidates].sort(rankLines)[0])
    .sort(rankLines)
    .map((l) => {
      const piece = pieceById.get(l.pieceId)!;
      const top = [...l.highlights.values()].sort(
        (a, b) => b.count - a.count || b.end - b.start - (a.end - a.start)
      )[0];
      return {
        text: l.text,
        highlight: { start: top.start, end: top.end },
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

  const best = [...riffSummaries].sort(
    (a, b) =>
      b.wordCount + b.responseCount * 50 - (a.wordCount + a.responseCount * 50)
  )[0];
  const topPrompt = best
    ? { ...best, prompt: best.prompt && clip(best.prompt, 240) }
    : null;

  // The top three commenters, each with up to three of their comments on
  // other people's pieces: sentence-sized, longest first, from different
  // pieces where possible
  const samplesFor = (personId: string) => {
    const theirs = (writtenByAuthor.get(personId) ?? [])
      .filter(
        ({ c, text }) =>
          authorOf(c.pieceId) !== personId &&
          text.length >= 20 &&
          text.length <= 160
      )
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

  return {
    year,
    club: { id: club.id, name: club.name, bannerImage: club.bannerImage },
    members: club.members.map((m) => people[m.user.id]),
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
    pieces: allPieces,
    mostWords: topCounts(wordsBy, 3),
    topWords: topWordsOf(paragraphsByPiece),
    mostComments,
    longestPieces: [...allPieces]
      .sort((a, b) => b.wordCount - a.wordCount)
      .slice(0, 3),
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
    late: { people: topCounts(lateBy, 3), pieces: latePieces.slice(0, 3) },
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

// The most covers a Home card cycles through
const CARD_COVERS = 60;

export interface WrappedCard {
  id: string;
  name: string;
  bannerImage: string | null;
  covers: string[]; // the year's piece covers, in riff order
}

// Home's check: which of this person's clubs have a Wrapped right now, with
// what their cards show. One query, filtered by membership, so Home can run
// it alongside its other first-round queries.
export async function clubsWithWrapped(
  userId: string,
  now: Date = new Date()
): Promise<{ year: number; clubs: WrappedCard[] } | null> {
  const year = wrappedYearFor(now);
  if (year === null) return null;
  const riffs = await prisma.riff.findMany({
    where: {
      club: { members: { some: { userId } }, isArchived: false },
      ...wrappedRiffWhere(year),
    },
    select: {
      club: {
        select: { id: true, name: true, bannerImage: true, updatedAt: true },
      },
      pieces: {
        where: {
          submittedAt: { not: null },
          piece: { coverImage: { not: null } },
        },
        select: { piece: { select: { coverImage: true } } },
      },
    },
    orderBy: { deadline: "asc" },
  });

  const byClub = new Map<
    string,
    { card: WrappedCard; riffs: number; updatedAt: Date }
  >();
  for (const r of riffs) {
    if (!r.club) continue;
    const entry = byClub.get(r.club.id) ?? {
      card: {
        id: r.club.id,
        name: r.club.name,
        bannerImage: r.club.bannerImage,
        covers: [],
      },
      riffs: 0,
      updatedAt: r.club.updatedAt,
    };
    entry.riffs++;
    for (const { piece } of r.pieces) {
      const cover = piece.coverImage!;
      if (
        entry.card.covers.length < CARD_COVERS &&
        !entry.card.covers.includes(cover)
      )
        entry.card.covers.push(cover);
    }
    byClub.set(r.club.id, entry);
  }
  const clubs = [...byClub.values()]
    .filter((e) => e.riffs >= WRAPPED_MIN_RIFFS)
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
    .map((e) => e.card);
  return clubs.length ? { year, clubs } : null;
}
