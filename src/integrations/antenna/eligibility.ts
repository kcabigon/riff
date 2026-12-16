// integration: antenna
//
// Which pieces get "Antenna" (Create Antenna) in their menu: the ones
// Antenna can make something of. A story's scenes are its photos, so a piece
// needs enough of them for its words. Server side, on the pieces' saved
// HTML; the menus get only the answer, and the ticket route checks again.
//
// Both numbers are first guesses; tune them on real pieces.

import { isRiffImageUrl } from "@/lib/upload-image";

/** Photos a piece needs at least, in its body (the cover doesn't count). */
export const ANTENNA_MIN_PHOTOS = 3;
/** Words a piece may have for each of its photos, at most. */
export const ANTENNA_MAX_WORDS_PER_PHOTO = 250;

/** What the writer is told when a piece doesn't qualify. */
export const ANTENNA_NOT_READY_MESSAGE = `Antenna needs at least ${ANTENNA_MIN_PHOTOS} photos in the piece, and one for every ${ANTENNA_MAX_WORDS_PER_PHOTO} words.`;

/** The photos in a piece's body: images on Riff's storage, the only ones Antenna takes. */
export function countAntennaPhotos(contentHtml: string): number {
  let count = 0;
  for (const match of contentHtml.matchAll(/<img\b[^>]*\bsrc="([^"]*)"/gi)) {
    if (isRiffImageUrl(match[1])) count++;
  }
  return count;
}

/**
 * Whether a piece can be made into an Antenna: at least ANTENNA_MIN_PHOTOS
 * photos, and no more than ANTENNA_MAX_WORDS_PER_PHOTO words for each. With
 * 3 photos that's up to 750 words; 1,000 words needs 4; 2,000 needs 8.
 */
export function canCreateAntenna(
  contentHtml: string,
  wordCount: number | null
): boolean {
  const photos = countAntennaPhotos(contentHtml);
  if (photos < ANTENNA_MIN_PHOTOS) return false;
  return (wordCount ?? 0) <= photos * ANTENNA_MAX_WORDS_PER_PHOTO;
}
