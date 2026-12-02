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

// A club needs more than this many revealed riffs in the year to get one
export const WRAPPED_MIN_RIFFS = 3;

// The mosaic shows every image up to this many (tiles get tiny past it)
const MAX_MOSAIC_IMAGES = 400;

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
  readMinutes: number;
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
    people: number; // different people who commented or reacted
    responderIds: string[];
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
  pieces: { id: string; html: string }[]
): { word: string; count: number }[] {
  const counts = new Map<string, number>();
  const piecesWith = new Map<string, Set<string>>();
  for (const piece of pieces) {
    const text = paragraphsOf(piece.html)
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
      seen.add(piece.id);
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
  });
  if (riffs.length < WRAPPED_MIN_RIFFS) return null;

  const riffIds = riffs.map((r) => r.id);
  const [comments, reads, nextRiff, revealedCount] = await Promise.all([
    prisma.comment.findMany({
      where: { riffId: { in: riffIds } },
      select: {
        id: true,
        content: true,
        pieceId: true,
        riffId: true,
        authorId: true,
        parentId: true,
        selectedText: true,
        selectionStart: true,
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
        readMinutes: pr.piece.readLengthMin,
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
    readMinutes: p.readMinutes,
    riffTitle: p.riffTitle,
  });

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
  const paragraphsByPiece = new Map(
    allPieces.map((p) => [p.id, paragraphsOf(p.html)])
  );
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
      bump(commentsBy, c.authorId);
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

  // Better late than never: pieces turned in after their riff's deadline
  const lateBy = new Map<string, number>();
  const latePieces: ClubWrapped["late"]["pieces"] = [];
  for (const r of riffs) {
    if (!r.deadline) continue;
    for (const pr of r.pieces) {
      if (!pr.submittedAt) continue;
      const minutesLate = Math.floor(
        (pr.submittedAt.getTime() - r.deadline.getTime()) / 60000
      );
      if (minutesLate <= 0) continue;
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

  // A piece's biggest conversation: the top-level comment (by someone other
  // than the writer) with the most replies, longer first on a tie
  const replyCounts = new Map<string, number>();
  for (const c of comments) if (c.parentId) bump(replyCounts, c.parentId);
  const topThreadOf = (pieceId: string) => {
    const writer = authorOf(pieceId);
    const best = comments
      .filter(
        (c) =>
          c.pieceId === pieceId &&
          !c.parentId &&
          c.authorId !== writer &&
          !isReaction(c.content)
      )
      .map((c) => ({
        c,
        text: readComment(c.content).text,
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
      ...stripHtml(p),
      people: pieceResponders.get(p.id)?.size ?? 0,
      responderIds: [...(pieceResponders.get(p.id) ?? [])],
      topThread: topThreadOf(p.id),
      comments: pieceComments.get(p.id) ?? 0,
      reactions: pieceReactions.get(p.id) ?? 0,
    }))
    .filter((p) => p.people > 0)
    // How many people a piece reached, not how long one thread ran; the
    // number of comments and reactions only breaks ties
    .sort(
      (a, b) =>
        b.people - a.people ||
        b.comments + b.reactions - (a.comments + a.reactions)
    )
    .slice(0, 3);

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
    linesByWriter.set(writer, [...(linesByWriter.get(writer) ?? []), line]);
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
    topWords: topWordsOf(allPieces),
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

// Cheap check for the entry points: which of these clubs have a Wrapped right
// now (enough revealed riffs in this year), with what the Home cards show.
export async function clubsWithWrapped(
  clubIds: string[],
  now: Date = new Date()
): Promise<{
  year: number;
  clubs: {
    id: string;
    name: string;
    bannerImage: string | null;
    covers: string[]; // the year's piece covers, in riff order, for the card
  }[];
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
  const yearRange = {
    gte: new Date(year, 0, 1),
    lt: new Date(year + 1, 0, 1),
  };
  const [clubs, submissions] = await Promise.all([
    prisma.club.findMany({
      where: { id: { in: ready } },
      select: { id: true, name: true, bannerImage: true },
      orderBy: { updatedAt: "desc" },
    }),
    // Same scope as Wrapped itself: submitted pieces in the year's revealed
    // riffs, only the ones with a cover
    prisma.pieceRiff.findMany({
      where: {
        submittedAt: { not: null },
        piece: { coverImage: { not: null } },
        riff: {
          clubId: { in: ready },
          status: { in: ["REVEALED", "COMPLETED"] },
          deadline: yearRange,
        },
      },
      select: {
        piece: { select: { coverImage: true } },
        riff: { select: { clubId: true } },
      },
      orderBy: { riff: { deadline: "asc" } },
    }),
  ]);
  const coversByClub = new Map<string, string[]>();
  for (const s of submissions) {
    const clubId = s.riff.clubId!;
    const covers = coversByClub.get(clubId) ?? [];
    const cover = s.piece.coverImage!;
    if (!covers.includes(cover) && covers.length < CARD_COVERS)
      covers.push(cover);
    coversByClub.set(clubId, covers);
  }
  return {
    year,
    clubs: clubs.map((c) => ({ ...c, covers: coversByClub.get(c.id) ?? [] })),
  };
}
