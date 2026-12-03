// The pieces every Wrapped (club and personal) is made of: the people and
// pieces it shows, and the stats worked out the same way for any set of
// pieces: Lines of the Year, images, the soundtrack, the longest pieces.
import { firstNameOf } from "@/lib/names";
import { extractAllImages } from "@/lib/extract-first-image";
import { clip, findParagraph, spotifyEmbeds, type Paragraph } from "./text";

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

// A passage readers responded to, for Lines of the Year
export interface WrappedLine {
  text: string; // the whole paragraph
  // The part readers highlighted most, as offsets into text
  highlight: { start: number; end: number };
  pieceId: string;
  pieceTitle: string;
  coverImage: string | null; // the line's piece, shown behind it
  authorId: string;
  responses: number;
  reactions: string[]; // the emoji left on it, most used first
}

// A song from a piece's Spotify block, as the Soundtrack slide shows it:
// its cover and name (looked up from Spotify), and the piece it's in
export interface WrappedTrack {
  id: string; // the Spotify link it came from
  title: string;
  coverUrl: string | null;
  pieceTitle: string;
  authorId: string;
}

// A user row as Wrapped shows them
export function toWrappedPerson(u: {
  id: string;
  name: string | null;
  firstName: string | null;
  username: string | null;
  avatarUrl: string | null;
}): WrappedPerson {
  return {
    id: u.id,
    name: firstNameOf(u),
    fullName: u.name,
    username: u.username,
    avatarUrl: u.avatarUrl,
  };
}

export function topCounts(
  counts: Map<string, number>,
  limit: number
): { personId: string; count: number }[] {
  return [...counts.entries()]
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([personId, count]) => ({ personId, count }));
}

export const bump = (map: Map<string, number>, key: string, by = 1) =>
  map.set(key, (map.get(key) ?? 0) + by);

// Every distinct image: covers first, then what's inside the pieces
export function imagesOf(
  pieces: WrappedPiece[],
  htmlById: Map<string, string>
): string[] {
  const covers = pieces.map((p) => p.coverImage).filter(Boolean) as string[];
  const inline = pieces.flatMap((p) => extractAllImages(htmlById.get(p.id)!));
  return [...new Set([...covers, ...inline])];
}

// The Spotify songs in the pieces, each once, in piece order (links only;
// soundtrackOf looks up what they are)
function spotifyLinksOf(
  pieces: WrappedPiece[],
  htmlById: Map<string, string>
): { embedUrl: string; pieceTitle: string; authorId: string }[] {
  return [
    ...new Map(
      pieces.flatMap((p) =>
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
}

// The Soundtrack slide shows this many songs: three rows of two on a phone,
// two rows of three on a laptop
const SOUNDTRACK_SONGS = 6;
// Only real Spotify embeds count; anything else in a Spotify block is ignored
const SPOTIFY_EMBED =
  /^https:\/\/open\.spotify\.com\/embed\/(track|album|playlist|episode|show|artist)\/([A-Za-z0-9]+)/;
// Covers only ever come from Spotify's image servers
const SPOTIFY_IMAGES = /^https:\/\/([a-z0-9-]+\.)*(spotifycdn\.com|scdn\.co)\//;

// The songs in the pieces, with each one's name and cover from Spotify's
// public lookup (oEmbed: no account needed, but no artist either). Looked up
// on the server, remembered for a day; a song that can't be looked up is left
// out.
export async function soundtrackOf(
  pieces: WrappedPiece[],
  htmlById: Map<string, string>
): Promise<WrappedTrack[]> {
  const links = spotifyLinksOf(pieces, htmlById)
    .map((t) => ({ ...t, match: t.embedUrl.match(SPOTIFY_EMBED) }))
    .filter((t) => t.match)
    .slice(0, SOUNDTRACK_SONGS);
  const found = await Promise.all(
    links.map(async (t) => {
      const [, kind, id] = t.match!;
      const page = `https://open.spotify.com/${kind}/${id}`;
      try {
        const res = await fetch(
          `https://open.spotify.com/oembed?url=${encodeURIComponent(page)}`,
          { next: { revalidate: 86400 }, signal: AbortSignal.timeout(4000) }
        );
        if (!res.ok) return null;
        const data = (await res.json()) as {
          title?: string;
          thumbnail_url?: string;
        };
        if (!data.title) return null;
        return {
          id: t.embedUrl,
          title: data.title,
          coverUrl:
            data.thumbnail_url && SPOTIFY_IMAGES.test(data.thumbnail_url)
              ? data.thumbnail_url
              : null,
          pieceTitle: t.pieceTitle,
          authorId: t.authorId,
        };
      } catch {
        return null;
      }
    })
  );
  return found.filter((t): t is WrappedTrack => t !== null);
}

export function longestOf(pieces: WrappedPiece[], limit = 3): WrappedPiece[] {
  return [...pieces].sort((a, b) => b.wordCount - a.wordCount).slice(0, limit);
}

// Lines of the Year are paragraphs: every highlight is placed in the
// paragraph that holds it, so different highlights of the same paragraph add
// up. A highlight that can't be found (the piece changed since) stands on its
// own.
export interface LineCandidate {
  text: string;
  pieceId: string;
  people: Set<string>;
  emoji: Map<string, number>;
  highlights: Map<string, { start: number; end: number; count: number }>;
}

// Gathers the passages readers highlighted. Add each comment or reaction on a
// counted piece by someone other than its writer.
export function createLineCollector(
  paragraphsByPiece: Map<string, Paragraph[]>
) {
  const lineMap = new Map<string, LineCandidate>();
  return {
    add(
      c: {
        pieceId: string;
        authorId: string;
        parentId: string | null;
        content: string;
        selectedText: string | null;
        selectionStart: number | null;
      },
      reaction: boolean
    ) {
      const selected = c.selectedText?.trim();
      if (c.parentId || !selected || selected === "[Image]") return;
      const found = findParagraph(
        paragraphsByPiece.get(c.pieceId) ?? [],
        selected,
        c.selectionStart
      );
      const text = found ? found.paragraph.text : selected;
      if (text.length < 25) return;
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
    },
    candidates: () => [...lineMap.values()],
  };
}

// The paragraph the most different people responded to wins (more kinds of
// reaction, then more highlights, break ties)
const highlightCount = (l: LineCandidate) =>
  [...l.highlights.values()].reduce((n, h) => n + h.count, 0);
export const rankLines = (a: LineCandidate, b: LineCandidate) =>
  b.people.size - a.people.size ||
  b.emoji.size - a.emoji.size ||
  highlightCount(b) - highlightCount(a);

export function toWrappedLine(
  l: LineCandidate,
  piece: WrappedPiece
): WrappedLine {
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
}

export interface WrappedThread {
  text: string;
  authorId: string;
  replies: number;
}

// A piece's biggest conversation: the top-level written comment (by someone
// other than the writer) with the most replies, longer first on a tie
export function topThreadOf(
  written: {
    c: { id: string; authorId: string; parentId: string | null };
    text: string;
  }[],
  writerId: string,
  replyCounts: Map<string, number>
): WrappedThread | null {
  const best = written
    .filter(({ c }) => !c.parentId && c.authorId !== writerId)
    .map(({ c, text }) => ({ c, text, replies: replyCounts.get(c.id) ?? 0 }))
    .filter((t) => t.text.length >= 12)
    .sort((a, b) => b.replies - a.replies || b.text.length - a.text.length)[0];
  if (!best) return null;
  return {
    text: clip(best.text, 200),
    authorId: best.c.authorId,
    replies: best.replies,
  };
}

// A piece with who responded to it, for Most discussed
export interface WrappedDiscussed extends WrappedPiece {
  responderIds: string[]; // different people who commented or reacted
  comments: number;
  reactions: number;
  // The comment that started its biggest conversation
  topThread: WrappedThread | null;
}

// The pieces that reached the most different people (comments and reactions
// only break ties: how many people a piece reached, not how long one thread
// ran), most first, each with its biggest conversation
export function mostDiscussedOf(
  pieces: WrappedPiece[],
  responders: Map<string, Set<string>>,
  comments: Map<string, number>,
  reactions: Map<string, number>,
  topThread: (pieceId: string) => WrappedThread | null,
  limit: number
): WrappedDiscussed[] {
  return pieces
    .map((p) => ({
      ...p,
      responderIds: [...(responders.get(p.id) ?? [])],
      comments: comments.get(p.id) ?? 0,
      reactions: reactions.get(p.id) ?? 0,
    }))
    .filter((p) => p.responderIds.length > 0)
    .sort(
      (a, b) =>
        b.responderIds.length - a.responderIds.length ||
        b.comments + b.reactions - (a.comments + a.reactions)
    )
    .slice(0, limit)
    .map((p) => ({ ...p, topThread: topThread(p.id) }));
}
