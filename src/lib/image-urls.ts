// Images live in the public "images" bucket under random UUID file names
// (/api/upload/image), so a file name alone identifies one image wherever its
// URL is stored. The name is matched exactly, so a period ending a sentence
// after a link isn't taken as part of it. Safe to import from client and
// server code.
const FILE_NAME = String.raw`[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:jpg|png|gif|webp)`;
const URL_PREFIX = String.raw`https:\/\/[a-z0-9-]+\.supabase\.co\/storage\/v1\/object\/public\/images\/`;

const IMAGE_URL = new RegExp(`${URL_PREFIX}(${FILE_NAME})`, "gi");

/** File names of every Riff image linked from the given strings (URLs or HTML). */
export function extractImageNames(
  ...sources: (string | null | undefined)[]
): string[] {
  const names = new Set<string>();
  for (const source of sources) {
    if (!source) continue;
    for (const match of source.matchAll(IMAGE_URL)) names.add(match[1]);
  }
  return [...names];
}

const IMAGE_URL_FULL = new RegExp(`${URL_PREFIX}${FILE_NAME}`, "gi");

/** Every Riff image URL in the given strings, keyed by file name. */
export function extractImageUrls(
  ...sources: (string | null | undefined)[]
): Map<string, string> {
  const urls = new Map<string, string>();
  for (const source of sources) {
    if (!source) continue;
    for (const [url] of source.matchAll(IMAGE_URL_FULL)) {
      urls.set(url.slice(url.lastIndexOf("/") + 1), url);
    }
  }
  return urls;
}
