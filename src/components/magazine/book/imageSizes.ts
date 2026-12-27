// Natural size of each photo by src, so layout doesn't wait on drawing
export type ImageSizes = Map<string, { width: number; height: number }>;

// Give up waiting on a photo's size after this long and lay out without it
const IMAGE_WAIT_MS = 6000;

/**
 * Loads every photo in the given pieces (and any `extra` addresses) and
 * resolves with their sizes once they and the fonts are in. A photo that
 * fails or takes too long is left out.
 */
export async function loadImageSizes(
  sources: HTMLElement[],
  extra: string[] = []
): Promise<ImageSizes> {
  const srcs = new Set<string>(extra);
  for (const source of sources) {
    source
      .querySelectorAll("img")
      .forEach((img) => srcs.add(img.getAttribute("src") ?? ""));
  }
  srcs.delete("");
  const sizes: ImageSizes = new Map();
  const loads = [...srcs].map(
    (src) =>
      new Promise<void>((resolve) => {
        const img = new window.Image();
        img.onload = () => {
          sizes.set(src, {
            width: img.naturalWidth,
            height: img.naturalHeight,
          });
          resolve();
        };
        img.onerror = () => resolve();
        img.src = src;
      })
  );
  const giveUp = new Promise<void>((resolve) =>
    window.setTimeout(resolve, IMAGE_WAIT_MS)
  );
  await Promise.race([Promise.all(loads), giveUp]);
  await document.fonts?.ready.catch(() => undefined);
  return sizes;
}
