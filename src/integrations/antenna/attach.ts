// integration: antenna
//
// Server only. Coming back from Antenna: after publishing a story made with
// "Create Antenna", Antenna's "Add to your Riff piece" opens
// `/write/<pieceId>?antenna=<the story's link>` (the handoff contract,
// handoff.ts). The write page calls attachAntennaStory first: it puts the
// story at the top of the piece on the server, so the author can land on the
// read page and see the piece as readers will. When it can't (not the
// author, not a story link), the editor opens as usual and useAntennaReturn
// is the fallback.

import { prisma } from "@/lib/prisma";
import { ANTENNA_ENABLED } from "./config";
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

/**
 * Puts the story at the top of the author's piece, once (not again when the
 * piece already has it). Returns null when it doesn't apply: Antenna is off,
 * the link isn't a story on this Riff's Antenna, or the piece isn't this
 * user's. Otherwise `readable` says whether the author can open the piece's
 * read page (published, or in a revealed riff); if not, they go to the
 * editor.
 */
export async function attachAntennaStory(
  pieceId: string,
  userId: string,
  link: string
): Promise<{ readable: boolean } | null> {
  if (!ANTENNA_ENABLED) return null;
  const story = parseAntennaStory(link);
  if (!story) return null;

  const piece = await prisma.piece.findUnique({
    where: { id: pieceId },
    select: {
      authorId: true,
      currentContent: true,
      publishedAt: true,
      riffs: {
        where: { riff: { status: "REVEALED" } },
        select: { riffId: true },
        take: 1,
      },
    },
  });
  if (!piece || piece.authorId !== userId) return null;
  const readable = piece.publishedAt !== null || piece.riffs.length > 0;

  const content = piece.currentContent ?? "";
  if (content.includes(`data-story="${escapeAttr(story.url)}"`)) {
    return { readable };
  }

  const embed = antennaEmbedHtml(story);
  await prisma.$transaction([
    prisma.piece.update({
      where: { id: pieceId },
      data: { currentContent: embed + content },
    }),
    // Passage comments are anchored by their place in the HTML; everything
    // moved down by the embed's length. Image comments ("[Image]") aren't
    // anchored that way (see the autosave route), so they stay.
    prisma.comment.updateMany({
      where: {
        pieceId,
        selectionStart: { not: null },
        selectedText: { not: "[Image]" },
      },
      data: {
        selectionStart: { increment: embed.length },
        selectionEnd: { increment: embed.length },
      },
    }),
  ]);
  return { readable };
}
