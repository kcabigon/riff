// Images live in the public "images" bucket under random UUID file names, so
// a file name alone identifies one image wherever its URL is stored. Safe to
// import from client and server code.
const IMAGE_URL =
  /https:\/\/[a-z0-9-]+\.supabase\.co\/storage\/v1\/object\/public\/images\/([A-Za-z0-9._-]+)/gi;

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

const IMAGE_URL_FULL =
  /https:\/\/[a-z0-9-]+\.supabase\.co\/storage\/v1\/object\/public\/images\/[A-Za-z0-9._-]+/gi;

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
