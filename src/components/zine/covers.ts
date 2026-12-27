// The cover templates: what each one needs, and what it starts with.

import { ACCENTS } from "@/components/magazine/book/parts";
import type {
  CoverChoice,
  CoverStyle,
  ZinePieceInfo,
  ZineSourceInfo,
} from "./types";

/** The templates to choose from, each with its layouts, the usual one first. */
export const TEMPLATES: {
  label: string;
  layouts: { value: CoverStyle; label: string }[];
}[] = [
  { label: "Color", layouts: [{ value: "color", label: "Color" }] },
  {
    label: "One photo",
    layouts: [
      { value: "photo", label: "Full page" },
      { value: "framed", label: "Framed" },
    ],
  },
  {
    label: "Photo grid",
    layouts: [
      { value: "grid", label: "Black band" },
      { value: "framed-grid", label: "Framed" },
      { value: "blocks", label: "Blocks" },
    ],
  },
  {
    label: "Club banner",
    layouts: [{ value: "banner", label: "Club banner" }],
  },
];

// Riff's colors (DESIGN-SYSTEM.md)
export const COVER_COLORS = [
  { value: "#00FF66", label: "Green" },
  { value: "#01EFFC", label: "Blue" },
  { value: "#EECF01", label: "Yellow" },
  { value: "#FF6B35", label: "Orange" },
  { value: "#C01582", label: "Pink" },
  { value: "#955CB5", label: "Purple" },
  { value: "#000000", label: "Black" },
  { value: "#FFFFFF", label: "White" },
];

const ONE_PHOTO: CoverStyle[] = ["photo", "framed"];
const MANY_PHOTOS: CoverStyle[] = ["grid", "framed-grid", "blocks"];
export const takesOnePhoto = (style: CoverStyle) => ONE_PHOTO.includes(style);
export const takesPhotos = (style: CoverStyle) => MANY_PHOTOS.includes(style);

// What's behind each layout to start with. The ones left out are all photo.
export const NOISE = "noise";
const BACKGROUNDS: Partial<Record<CoverStyle, string>> = {
  color: "#00FF66",
  framed: "#FFFFFF",
  "framed-grid": "#FFFFFF",
  blocks: "#EECF01",
  banner: NOISE,
};
/** The layout's background, or null when photos cover all of it. */
export const backgroundOf = (cover: CoverChoice, style: CoverStyle) =>
  BACKGROUNDS[style]
    ? (cover.backgrounds[style] ?? BACKGROUNDS[style] ?? null)
    : null;
/** Whether a layout stays readable on noise. */
export const takesNoise = (style: CoverStyle) =>
  style === "color" || style === "banner";

// Fewest photos that make a grid, and the most each template has room for
export const MIN_GRID = 2;
const MAX_GRID: Partial<Record<CoverStyle, number>> = {
  grid: 8,
  "framed-grid": 6,
  blocks: 4,
};
export const maxPhotos = (style: CoverStyle) => MAX_GRID[style] ?? 1;
// A grid left alone has a photo from each piece, up to this many (a frame has
// less room), and is filled up to a page's worth from inside the pieces
const autoMost = (style: CoverStyle) => (style === "framed-grid" ? 4 : 6);
const AUTO_ENOUGH = 4;

/** Every photo a cover can use: piece covers first, then photos in pieces. */
export function allPhotos(
  pieces: Pick<ZinePieceInfo, "id" | "coverImage">[],
  inPieces: Record<string, string[]>
): string[] {
  const covers = pieces.flatMap((p) => (p.coverImage ? [p.coverImage] : []));
  return [
    ...new Set([...covers, ...pieces.flatMap((p) => inPieces[p.id] ?? [])]),
  ];
}

/** The photos in a grid: the ones picked, or one from each piece. */
export function gridPhotos(
  cover: CoverChoice,
  style: CoverStyle,
  pieces: Pick<ZinePieceInfo, "id" | "coverImage">[],
  inPieces: Record<string, string[]>,
  banner: string | null
): string[] {
  const all = allPhotos(pieces, inPieces);
  const most = maxPhotos(style);
  if (cover.photos) {
    // (a picked photo's piece can have been taken out since)
    return cover.photos
      .filter((src) => src === banner || all.includes(src))
      .slice(0, most);
  }
  const each = pieces.flatMap((p) => p.coverImage ?? inPieces[p.id]?.[0] ?? []);
  const picked = [...new Set(each)].slice(0, Math.min(most, autoMost(style)));
  for (const src of all) {
    if (picked.length >= AUTO_ENOUGH) break;
    if (!picked.includes(src)) picked.push(src);
  }
  return picked;
}

/** The template that can be drawn: without its photos, a plain color. */
export function styleOf(
  cover: CoverChoice,
  has: { photo: boolean; photos: number; banner: boolean }
): CoverStyle {
  if (takesOnePhoto(cover.style) && !has.photo) return "color";
  if (takesPhotos(cover.style) && has.photos < MIN_GRID) return "color";
  if (cover.style === "banner" && !has.banner) return "color";
  return cover.style;
}

// The strip down the spine side comes with these unless it's turned off
const STRIPPED: CoverStyle[] = ["photo", "framed", "framed-grid"];
const STRIP_COLOR = "#FF6B35";
export const stripOf = (cover: CoverChoice, style: CoverStyle) =>
  cover.strip === undefined
    ? STRIPPED.includes(style)
      ? STRIP_COLOR
      : null
    : cover.strip;

/** Black or white, whichever reads better on a color. */
export function inkOn(color: string): "#000000" | "#FFFFFF" {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const part = parseInt(color.slice(at, at + 2), 16) / 255;
    return part <= 0.03928 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  });
  const light = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  // (where black's and white's contrast are equal)
  return light > 0.179 ? "#000000" : "#FFFFFF";
}

/**
 * The color the pages inside pick up from the cover: its background, or its
 * strip. They're printed in black type, so a dark color won't do.
 */
export const insideColor = (cover: CoverChoice, style: CoverStyle) =>
  [backgroundOf(cover, style), stripOf(cover, style)].find(
    (color) =>
      color &&
      color !== NOISE &&
      color.toUpperCase() !== "#FFFFFF" &&
      inkOn(color) === "#000000"
  ) ?? ACCENTS[0];

/** The cover a new zine starts with: whichever its photos suit best. */
export function firstCover(
  info: ZineSourceInfo,
  pieceIds: string[]
): CoverChoice {
  const covers = info.pieces.filter(
    (p) => p.coverImage && pieceIds.includes(p.id)
  );
  return {
    style:
      covers.length >= AUTO_ENOUGH
        ? "grid"
        : info.banner
          ? "banner"
          : covers.length
            ? "framed"
            : "color",
    photo: covers[0]?.coverImage ?? null,
    photos: null,
    focus: {},
    backgrounds: {},
    writers: true,
    name: info.name,
    title: info.title,
    issue: info.issue,
    date: info.date,
  };
}
