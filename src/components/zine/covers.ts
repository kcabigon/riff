// The cover templates: what each one needs, and what it starts with.

import { ACCENTS } from "@/components/magazine/book/parts";
import type {
  CoverChoice,
  CoverStyle,
  CoverWords,
  ZinePieceInfo,
  ZineSourceInfo,
} from "./types";

/** The templates to choose from, by what they're made of. */
export const TEMPLATES: {
  label: string;
  styles: { value: CoverStyle; label: string }[];
}[] = [
  {
    label: "One photo",
    styles: [
      { value: "poster", label: "Poster" },
      { value: "photo", label: "Shaded" },
      { value: "two-ink", label: "Two inks" },
      { value: "framed", label: "Framed" },
      { value: "bordered", label: "Bordered" },
    ],
  },
  {
    label: "Several photos",
    styles: [
      { value: "grid", label: "Black band" },
      { value: "framed-grid", label: "Framed grid" },
      { value: "blocks", label: "Blocks" },
    ],
  },
  {
    label: "No photo needed",
    styles: [
      { value: "color", label: "Color" },
      { value: "banner", label: "Club banner" },
    ],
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

// The dark one of two inks: Riff's colors that read on a light one
export const INK_COLORS = COVER_COLORS.filter(({ label }) =>
  ["Black", "Pink", "Purple"].includes(label)
);

const ONE_PHOTO: CoverStyle[] = [
  "poster",
  "photo",
  "two-ink",
  "framed",
  "bordered",
];
const MANY_PHOTOS: CoverStyle[] = ["grid", "framed-grid", "blocks"];
export const takesOnePhoto = (style: CoverStyle) => ONE_PHOTO.includes(style);
export const takesPhotos = (style: CoverStyle) => MANY_PHOTOS.includes(style);

// What's behind each template to start with. The ones left out are all photo.
export const NOISE = "noise";
const BACKGROUNDS: Partial<Record<CoverStyle, string>> = {
  color: "#00FF66",
  "two-ink": "#EECF01",
  framed: "#FFFFFF",
  bordered: "#FF6B35",
  "framed-grid": "#FFFFFF",
  blocks: "#EECF01",
  banner: NOISE,
};
/** The template's background, or null when photos cover all of it. */
export const backgroundOf = (cover: CoverChoice, style: CoverStyle) =>
  BACKGROUNDS[style]
    ? (cover.backgrounds[style] ?? BACKGROUNDS[style] ?? null)
    : null;
/** Whether a template stays readable on noise. */
export const takesNoise = (style: CoverStyle) =>
  style === "color" || style === "banner";

/** The dark one of two inks. */
export const inkOf = (cover: CoverChoice) =>
  cover.inks?.["two-ink"] ?? "#000000";

/** Which of its words a cover prints. */
export function wordsOn(
  cover: CoverChoice,
  style: CoverStyle
): Record<CoverWords, boolean> {
  const band =
    style === "grid" ||
    (style === "banner" && backgroundOf(cover, style) === NOISE);
  const noisyColor = style === "color" && backgroundOf(cover, style) === NOISE;
  const brief =
    style === "poster" || style === "two-ink" || style === "bordered";
  return {
    name: true,
    title: !band,
    issue: true,
    // (these have room for one of the two)
    date: !(band || brief || noisyColor || style === "banner") || !cover.issue,
    writers: !band && !brief,
  };
}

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

/** How light a color is, from 0 to 1 (its relative luminance). */
export function lightOf(color: string): number {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const part = parseInt(color.slice(at, at + 2), 16) / 255;
    return part <= 0.03928 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Contrast between two lightnesses, from 1 (none) to 21. */
export const contrast = (a: number, b: number) =>
  (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

/** Black or white, whichever reads better on something this light. */
export const inkOnLight = (light: number): "#000000" | "#FFFFFF" =>
  // (where black's and white's contrast are equal)
  light > 0.179 ? "#000000" : "#FFFFFF";

/** Black or white, whichever reads better on a color. */
export const inkOn = (color: string) => inkOnLight(lightOf(color));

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
