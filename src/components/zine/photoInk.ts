"use client";

// Reading and recoloring a cover photo's pixels: printing it in two inks, and
// telling what color of type will read on it.

import { useEffect, useState } from "react";
import { channels, luminance } from "./covers";
import { SHEET } from "./sheet";

// While a color is being dragged, wait for it to settle before redrawing
const SETTLE_MS = 120;
// The part of a poster's photo that its name sits on, from the top
const NAME_AREA = 0.3;
const JPEG_QUALITY = 0.92;
// Dots across a photocopied photo, and how wide it's drawn to keep them crisp
const DOTS_ACROSS = 130;
const COPY_WIDTH = 1600;
// How wide a photo is drawn for a small preview of a cover
const SMALL_WIDTH = 320;
// Recolored photos kept at once, apart from any more that are being shown; a
// cover and its previews need about ten
const MAX_KEPT = 30;

async function loadPixels(src: string): Promise<ImageBitmap> {
  const get = async (cache: RequestCache) => {
    const res = await fetch(src, { cache });
    if (!res.ok) throw new Error("Photo didn't load");
    return createImageBitmap(await res.blob());
  };
  try {
    return await get("default");
  } catch {
    // (a copy the browser kept from an <img> can't always be read)
    return get("reload");
  }
}

interface InkedOptions {
  // In dots, like a photocopy
  dots?: boolean;
  small?: boolean;
}

/**
 * The photo with its darks in one color and its lights in the other, smoothly
 * or in dots like a photocopy.
 */
async function printInTwoInks(
  src: string,
  ink: string,
  paper: string,
  { dots = false, small = false }: InkedOptions
): Promise<Blob> {
  const photo = await loadPixels(src);
  const canvas = document.createElement("canvas");
  canvas.width = small ? SMALL_WIDTH : dots ? COPY_WIDTH : photo.width;
  canvas.height = Math.round((photo.height * canvas.width) / photo.width);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No canvas");
  ctx.drawImage(photo, 0, 0, canvas.width, canvas.height);
  photo.close();
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const { data } = image;

  const lightness = new Uint8Array(data.length / 4);
  const counts = new Uint32Array(256);
  for (let n = 0; n < lightness.length; n++) {
    const at = n * 4;
    lightness[n] =
      0.299 * data[at] + 0.587 * data[at + 1] + 0.114 * data[at + 2];
    counts[lightness[n]]++;
  }
  // Stretch the contrast, so a flat phone photo still gets both inks
  const levelAt = (share: number) => {
    let seen = 0;
    for (let level = 0; level < 256; level++) {
      seen += counts[level];
      if (seen >= lightness.length * share) return level;
    }
    return 255;
  };
  const darkest = levelAt(0.01);
  const lightest = Math.max(darkest + 1, levelAt(0.96));

  const from = channels(ink);
  const to = channels(paper);
  const mix = (share: number) =>
    from.map((c, n) => Math.round(c + (to[n] - c) * share));
  const mixes = Array.from({ length: 256 }, (_, level) =>
    mix(Math.min(1, Math.max(0, (level - darkest) / (lightest - darkest))))
  );
  const inks = Array.from({ length: 256 }, (_, level) => mix(level / 255));
  // The dots are a grid turned 45 degrees: a wave each way, added up
  const { width, height } = canvas;
  const wave = Float32Array.from({ length: width + height }, (_, n) =>
    Math.cos((n * Math.PI * DOTS_ACROSS) / width)
  );
  const dotted = (n: number) => {
    const x = n % width;
    const y = (n - x) / width;
    const share = (lightness[n] - darkest) / (lightest - darkest);
    const screen = 0.5 + 0.42 * wave[x + y] * wave[Math.abs(x - y)];
    return Math.min(255, Math.max(0, 128 + (share - screen) * 900));
  };
  for (let n = 0; n < lightness.length; n++) {
    const [r, g, b] = dots ? inks[Math.round(dotted(n))] : mixes[lightness[n]];
    const at = n * 4;
    data[at] = r;
    data[at + 1] = g;
    data[at + 2] = b;
  }
  ctx.putImageData(image, 0, 0);
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("No picture"))),
      "image/jpeg",
      JPEG_QUALITY
    )
  );
}

// Addresses of recolored photos, the last used at the end: a cover and its
// previews show the same ones
interface Kept {
  url: Promise<string>;
  // How many covers are showing it: it can't go until they're done
  users: number;
}
const kept = new Map<string, Kept>();
function keep(key: string, draw: () => Promise<Blob>): Kept {
  const photo = kept.get(key) ?? {
    url: draw().then((blob) => URL.createObjectURL(blob)),
    users: 0,
  };
  photo.users += 1;
  kept.delete(key);
  kept.set(key, photo);
  photo.url.catch(() => kept.delete(key));
  for (const [oldest, old] of kept) {
    if (kept.size <= MAX_KEPT) break;
    if (old.users) continue;
    kept.delete(oldest);
    old.url.then(URL.revokeObjectURL, () => undefined);
  }
  return photo;
}

/**
 * Address of the photo in two inks; null until it's drawn, or if its pixels
 * can't be read. The last one stays up while a new one is drawn.
 */
export function useInked(
  src: string | null,
  ink: string,
  paper: string,
  { dots = false, small = false }: InkedOptions = {}
): string | null {
  const [drawn, setDrawn] = useState<{ src: string; url: string } | null>(null);
  useEffect(() => {
    if (!src) return;
    let cancelled = false;
    let photo: Kept | null = null;
    const timer = window.setTimeout(() => {
      photo = keep([src, ink, paper, dots, small].join(" "), () =>
        printInTwoInks(src, ink, paper, { dots, small })
      );
      photo.url
        .then((url) => {
          if (!cancelled) setDrawn({ src, url });
        })
        .catch(() => {
          if (!cancelled) setDrawn(null);
        });
    }, SETTLE_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (photo) photo.users -= 1;
    };
  }, [src, ink, paper, dots, small]);
  return drawn && drawn.src === src ? drawn.url : null;
}

/** How light a photo is behind a poster's name, from 0 to 1 (relative luminance). */
export interface NameArea {
  average: number;
  darkest: number;
  lightest: number;
}

async function readNameArea(
  src: string,
  [x, y]: [number, number]
): Promise<NameArea> {
  const photo = await loadPixels(src);
  // Drawn small, cropped as it is on the cover
  const canvas = document.createElement("canvas");
  canvas.width = 60;
  canvas.height = Math.round(
    (canvas.width * SHEET.height * NAME_AREA) / SHEET.width
  );
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No canvas");
  const pageHeight = (canvas.width * SHEET.height) / SHEET.width;
  const scale = Math.max(canvas.width / photo.width, pageHeight / photo.height);
  const width = photo.width * scale;
  const height = photo.height * scale;
  ctx.drawImage(
    photo,
    ((canvas.width - width) * x) / 100,
    ((pageHeight - height) * y) / 100,
    width,
    height
  );
  photo.close();
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const lights: number[] = [];
  for (let at = 0; at < data.length; at += 4) {
    lights.push(luminance(data[at], data[at + 1], data[at + 2]));
  }
  lights.sort((a, b) => a - b);
  return {
    average: lights.reduce((sum, n) => sum + n, 0) / lights.length,
    darkest: lights[Math.floor(lights.length * 0.1)],
    lightest: lights[Math.floor(lights.length * 0.9)],
  };
}

// The last one read: a cover, its preview and its controls all ask
let lastArea: { key: string; area: Promise<NameArea> } | null = null;
function nameAreaOf(src: string, focus: [number, number]): Promise<NameArea> {
  const key = [src, ...focus].join(" ");
  if (lastArea?.key !== key) lastArea = { key, area: readNameArea(src, focus) };
  return lastArea.area;
}

/** What a poster's name would sit on; null until it's known. */
export function useNameArea(
  src: string | null,
  focus: [number, number] = [50, 50]
): NameArea | null {
  const [area, setArea] = useState<{ src: string; area: NameArea } | null>(
    null
  );
  const [x, y] = focus;
  useEffect(() => {
    if (!src) return;
    let cancelled = false;
    nameAreaOf(src, [x, y])
      .then((read) => {
        if (!cancelled) setArea({ src, area: read });
      })
      .catch(() => {
        // Without it the type is black
      });
    return () => {
      cancelled = true;
    };
  }, [src, x, y]);
  return area && area.src === src ? area.area : null;
}
