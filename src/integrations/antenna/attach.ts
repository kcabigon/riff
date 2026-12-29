// integration: antenna
//
// Server only. Coming back from Antenna: after publishing a story made with
// "Create Antenna", Antenna's "Add to your Riff piece" opens
// `/write/<pieceId>?antenna=<the story's link>&sig=<sig>` (the handoff
// contract, handoff.ts). The write page calls attachAntennaStory first: it
// puts the story at the top of the piece on the server, so the author lands
// on the read page and sees the piece as readers will. Anything else (no or
// a wrong signature, not the author, not a story link) adds nothing and the
// editor opens as usual.

import { prisma } from "@/lib/prisma";
import { ANTENNA_ENABLED } from "./config";
import { verifyReturnSignature } from "./handoff";
import { antennaCoverUrl, parseAntennaStory, type AntennaStory } from "./story";

function escapeAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/** The embed's saved HTML, as the editor writes it (extension.ts renderHTML). */
export function antennaEmbedHtml(story: AntennaStory): string {
  return (
    `<div data-antenna-embed="" data-story="${escapeAttr(story.url)}">` +
    `<iframe src="${escapeAttr(antennaCoverUrl(story))}" title="Antenna story" loading="lazy" frameborder="0"></iframe>` +
    `</div>`
  );
}

/** Whether the piece already has the story, saved with or without the "@". */
function hasStory(content: string, story: AntennaStory): boolean {
  return [...content.matchAll(/data-story="([^"]*)"/g)].some(
    ([, link]) => parseAntennaStory(link)?.url === story.url
  );
}

/**
 * Puts the story at the top of the author's piece, once (not again when the
 * piece already has it). Returns null when it doesn't apply: Antenna is off,
 * the link isn't a story on this Riff's Antenna, Antenna didn't sign it for
 * this piece, or the piece isn't this user's. Otherwise `readable` says whether the author can open the piece's
 * read page (published, or in a revealed riff); if not, they go to the
 * editor.
 */
export async function attachAntennaStory(
  pieceId: string,
  userId: string,
  link: string,
  sig: string
): Promise<{ readable: boolean } | null> {
  if (!ANTENNA_ENABLED) return null;
  const story = parseAntennaStory(link);
  if (!story || !verifyReturnSignature(pieceId, story, sig)) return null;

  // Read, check and write with the piece unchanged in between (updatedAt),
  // so two returns at once can't both add it; the loser reads again
  for (let attempt = 0; attempt < 3; attempt++) {
    const piece = await prisma.piece.findUnique({
      where: { id: pieceId },
      select: {
        authorId: true,
        currentContent: true,
        updatedAt: true,
        publishedAt: true,
        riffs: {
          where: { submittedAt: { not: null }, riff: { status: "REVEALED" } },
          select: { riffId: true },
          take: 1,
        },
      },
    });
    if (!piece || piece.authorId !== userId) return null;
    const readable = piece.publishedAt !== null || piece.riffs.length > 0;

    const content = piece.currentContent ?? "";
    if (hasStory(content, story)) {
      return { readable };
    }

    // Passage comments are anchored by their place in the piece's visible
    // text; the embed has none, so they don't move
    const { count } = await prisma.piece.updateMany({
      where: { id: pieceId, updatedAt: piece.updatedAt },
      data: { currentContent: antennaEmbedHtml(story) + content },
    });
    if (count === 1) return { readable };
  }
  return null;
}
