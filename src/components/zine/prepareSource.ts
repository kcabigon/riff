// Gets a piece's rendered writing ready for paper, before the page-maker
// sees it: photos go where the person put them, and videos and songs, which
// paper can't play, are left out.

import { isEmbed } from "@/components/magazine/book/classify";
import type { ImageSizes } from "@/components/magazine/book/imageSizes";
import type { PhotoChoice, PhotoPlace } from "./types";

// Most photos on one shared page
const MAX_GROUP = 4;
// A photo at least this much wider than tall is shown whole on a page of its
// own unless told otherwise: filling a tall page would crop most of it away
const LANDSCAPE = 1.1;

export const isLandscape = (size?: { width: number; height: number }) =>
  !!size && size.width / size.height >= LANDSCAPE;

const photoOf = (block: Element): HTMLImageElement | null =>
  block instanceof HTMLImageElement
    ? block
    : block.tagName === "FIGURE"
      ? block.querySelector("img")
      : null;

/** Every photo standing on its own in a piece, once each, in order. */
export function photosIn(source: HTMLElement): string[] {
  const found = [...source.children]
    .map((block) => photoOf(block)?.getAttribute("src"))
    .filter((src): src is string => !!src);
  return [...new Set(found)];
}

export function prepareSource({
  source,
  photos,
  imageSizes,
  openerPhoto,
}: {
  // The read-only editor's content element
  source: HTMLElement;
  photos: Record<string, PhotoChoice>;
  imageSizes: ImageSizes;
  // The photo the piece already opens on, if it does
  openerPhoto: string | null;
}): HTMLElement {
  const ready = document.createElement("div");
  // Photos sharing a page: up to four go together, where the first one falls
  let group: HTMLElement | null = null;

  for (const child of [...source.children]) {
    const block = child.cloneNode(true) as HTMLElement;

    // An embed standing on its own goes whole; one inside a list or quote is
    // taken out of it
    if (isEmbed(block) || block.tagName === "IFRAME") continue;
    block.querySelectorAll("iframe").forEach((player) => player.remove());

    const photo = photoOf(block);
    const src = photo?.getAttribute("src");
    if (!photo || !src) {
      ready.append(block);
      continue;
    }
    photo.loading = "eager";
    const choice = photos[src] ?? {};
    const place: PhotoPlace = choice.place ?? "auto";
    // The photo the piece opens on isn't printed twice, unless asked for
    if (place === "hide" || (place === "auto" && src === openerPhoto)) continue;
    if (choice.focus) {
      photo.style.objectPosition = `${choice.focus[0]}% ${choice.focus[1]}%`;
    }
    if (place === "page") {
      if (choice.whole ?? isLandscape(imageSizes.get(src))) {
        block.classList.add("zn-whole");
      }
      block.dataset.mbPlace = "page";
    } else if (place === "group") {
      if (!group || group.children.length >= MAX_GROUP) {
        group = document.createElement("div");
        group.className = "zn-group";
        group.dataset.mbPlace = "page";
        ready.append(group);
      }
      const cell = document.createElement("div");
      cell.append(block);
      group.append(cell);
      continue;
    } else if (place !== "auto") {
      block.dataset.mbPlace = place;
    }
    ready.append(block);
  }

  for (const shared of ready.querySelectorAll<HTMLElement>(".zn-group")) {
    shared.dataset.count = String(shared.children.length);
    // Two tall photos stand side by side; otherwise they are stacked
    const landscape = [...shared.querySelectorAll("img")].some((img) =>
      isLandscape(imageSizes.get(img.getAttribute("src") ?? ""))
    );
    if (!landscape) shared.classList.add("zn-group-side");
  }
  return ready;
}
