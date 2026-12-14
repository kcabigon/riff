// integration: antenna
//
// Server only. What Riff gives Antenna for "Create Antenna": the author's
// own piece, as the handoff contract's export (handoff.ts). Only ever the
// piece's own words, photos and byline: no comments, no one else's writing.

import { Parser } from "htmlparser2";
import { prisma } from "@/lib/prisma";
import { getBaseUrl } from "@/lib/env";
import { escapeHtml } from "@/lib/html";
import { isRiffImageUrl } from "@/lib/upload-image";

export interface AntennaPieceExport {
  id: string;
  url: string;
  title: string;
  subtitle: string | null;
  /**
   * The piece's own cover, full size (as Riff keeps it), on Riff's photo
   * storage; null when it has none. Antenna makes it the story's cover.
   */
  cover: string | null;
  html: string;
  author: { name: string | null; username: string | null };
}

/**
 * The piece, when its author's email is `email` and verified; null
 * otherwise (the route answers the same 404 either way, never saying
 * whether the piece exists).
 */
export async function exportPieceForAntenna(
  pieceId: string,
  email: string
): Promise<AntennaPieceExport | null> {
  const piece = await prisma.piece.findUnique({
    where: { id: pieceId },
    select: {
      id: true,
      title: true,
      subtitle: true,
      coverImage: true,
      currentContent: true,
      author: {
        select: {
          email: true,
          emailVerified: true,
          name: true,
          username: true,
        },
      },
    },
  });
  if (!piece) return null;
  const { author } = piece;
  if (!author.emailVerified) return null;
  if (author.email.toLowerCase() !== email.toLowerCase()) return null;

  return {
    id: piece.id,
    // The piece's own page: only its readers can open it
    url: `${getBaseUrl()}/read/${piece.id}`,
    title: piece.title?.trim() || "Untitled",
    subtitle: piece.subtitle?.trim() || null,
    // Only a cover on Riff's own storage, the only photos Antenna accepts
    cover: isRiffImageUrl(piece.coverImage) ? piece.coverImage : null,
    html: antennaExportHtml(piece.currentContent),
    author: { name: author.name, username: author.username },
  };
}

// The writing Antenna reads: text blocks, emphasis, lists, quotes and photos.
const KEPT = new Set([
  "p",
  "h1",
  "h2",
  "h3",
  "blockquote",
  "ul",
  "ol",
  "li",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "br",
  "figure",
]);
// Never brought over, with everything inside them. Captions too: a story
// shows the photo, and Antenna would make the caption a line of the story.
const DROPPED = new Set([
  "iframe",
  "script",
  "style",
  "svg",
  "video",
  "audio",
  "figcaption",
]);
// Headings keep their level, except that an <h1> goes as an <h2>: Antenna
// takes an <h1> before any words as the story's title, but the title is
// Riff's own (sent apart). Antenna only notes that a line is a heading.
const RENAMED: Record<string, string> = { h1: "h2" };
// Embeds (YouTube, Spotify, Antenna): Riff-only, dropped whole
const isEmbed = (attribs: Record<string, string>) =>
  "data-youtube-video" in attribs ||
  "data-spotify-embed" in attribs ||
  "data-antenna-embed" in attribs;

/**
 * A piece's saved HTML as clean HTML for Antenna: only the tags above, no
 * attributes but a photo's src and alt, every bit of text escaped. Links
 * become their text; captions are left out; an <h1> becomes an <h2>. Photos
 * keep Riff's storage address (full size: the largest Riff keeps); Antenna
 * copies them in.
 */
export function antennaExportHtml(contentHtml: string): string {
  let out = "";
  let dropDepth = 0;
  // Each open tag: whether it was written out (so its close is too)
  const open: boolean[] = [];

  const parser = new Parser(
    {
      onopentag(name, attribs) {
        if (dropDepth > 0 || DROPPED.has(name) || isEmbed(attribs)) {
          dropDepth++;
          open.push(false);
          return;
        }
        if (name === "img") {
          const src = attribs.src ?? "";
          // Only photos on Riff's storage, as for the cover: Antenna copies
          // them in, and shouldn't be sent to fetch any other address
          if (isRiffImageUrl(src)) {
            out += `<img src="${escapeHtml(src)}" alt="${escapeHtml(attribs.alt ?? "")}">`;
          }
          open.push(false);
          return;
        }
        const kept = KEPT.has(name);
        const tag = RENAMED[name] ?? name;
        if (kept) out += name === "br" ? "<br>" : `<${tag}>`;
        open.push(kept && name !== "br");
      },
      ontext(text) {
        if (dropDepth === 0) out += escapeHtml(text);
      },
      onclosetag(name) {
        const written = open.pop();
        if (dropDepth > 0) {
          dropDepth--;
          return;
        }
        if (written) out += `</${RENAMED[name] ?? name}>`;
      },
    },
    { decodeEntities: true }
  );
  parser.write(contentHtml);
  parser.end();
  return out;
}
