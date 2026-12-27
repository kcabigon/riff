// The cover templates: what each one needs, and what it starts with.

import { ACCENTS } from "@/components/magazine/book/parts";
import { randomFrom, shuffled, type Random } from "./chance";
import type {
  CoverChoice,
  CoverEdge,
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
      { value: "minimal", label: "Minimal" },
    ],
  },
  {
    label: "Several photos",
    styles: [
      { value: "full-grid", label: "Full page" },
      { value: "grid", label: "Black band" },
      { value: "framed-grid", label: "Framed grid" },
      { value: "collage", label: "Punk collage" },
      { value: "scrapbook", label: "Scrapbook" },
    ],
  },
  {
    label: "No photo needed",
    styles: [
      { value: "riff", label: "Riff" },
      { value: "riff-small", label: "Riff small" },
      { value: "riff-diagonal", label: "Riff diagonal" },
      { value: "riff-band", label: "Riff 2" },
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
  "minimal",
];
const MANY_PHOTOS: CoverStyle[] = [
  "full-grid",
  "grid",
  "framed-grid",
  "collage",
  "scrapbook",
];
export const takesOnePhoto = (style: CoverStyle) => ONE_PHOTO.includes(style);
export const takesPhotos = (style: CoverStyle) => MANY_PHOTOS.includes(style);

// What's behind each template to start with. The ones left out are all photo.
export const NOISE = "noise";
export const DARK_NOISE = "dark-noise";
const BACKGROUNDS: Partial<Record<CoverStyle, string>> = {
  color: "#00FF66",
  "two-ink": "#EECF01",
  framed: "#FFFFFF",
  minimal: "#FFFFFF",
  "framed-grid": "#FFFFFF",
  collage: "#EECF01",
  scrapbook: "#FFFFFF",
  riff: "#000000",
  "riff-small": "#000000",
  "riff-diagonal": "#000000",
  "riff-band": NOISE,
  banner: NOISE,
};
/** The covers where the name drips like Riff's logo. */
export const drips = (style: CoverStyle) =>
  style === "riff" || style === "riff-small" || style === "riff-diagonal";
/** Riff's own covers, always in its fonts. */
export const isRiffs = (style: CoverStyle) =>
  drips(style) || style === "riff-band";

/** Which kinds of Riff's noise a template stays readable on. */
export const noisesFor = (style: CoverStyle) =>
  isRiffs(style)
    ? [NOISE, DARK_NOISE]
    : style === "banner" || style === "collage"
      ? [NOISE]
      : [];
const isNoise = (background: string) => !background.startsWith("#");
/** The template's background, or null when photos cover all of it. */
export function backgroundOf(
  cover: CoverChoice,
  style: CoverStyle
): string | null {
  const start = BACKGROUNDS[style] ?? null;
  const picked = start && cover.backgrounds[style];
  // (the color cover could once be noise)
  return picked && (!isNoise(picked) || noisesFor(style).includes(picked))
    ? picked
    : start;
}

/** The dark one of two inks. */
export const inkOf = (cover: CoverChoice) =>
  cover.inks?.["two-ink"] ?? "#000000";

// The color a name starts out in; the ones left out go by what's behind them
const NAME_COLORS: Partial<Record<CoverStyle, string>> = {
  photo: "#EECF01",
  "full-grid": "#FFFFFF",
  framed: "#C01582",
  "framed-grid": "#C01582",
};
const AUTO_NAME: CoverStyle[] = [
  "poster",
  "minimal",
  "color",
  "riff",
  "riff-small",
  "riff-diagonal",
];
/** The color picked for the name, or null when what's behind it decides. */
export const nameColorOf = (cover: CoverChoice, style: CoverStyle) =>
  cover.inks?.[style] ?? NAME_COLORS[style] ?? null;
/** Whether the name can be any color: not in a band, or in cut-out letters. */
export const takesNameColor = (style: CoverStyle) =>
  style in NAME_COLORS || AUTO_NAME.includes(style);
/** Whether it can be left to go by what's behind it. */
export const takesAutoName = (style: CoverStyle) => AUTO_NAME.includes(style);

// Papers for the scrapbook and collage
export const PAPER_COLORS = COVER_COLORS.filter(
  ({ label }) => !["Black", "White", "Purple"].includes(label)
).map(({ value }) => value);
/** The covers that look thrown together, and can be thrown again. */
export const takesShuffle = (style: CoverStyle) =>
  style === "collage" || style === "scrapbook";
/** Another background for one of them, never the one it has. */
export function anotherBackground(
  cover: CoverChoice,
  style: CoverStyle,
  random: Random
): string {
  const now = backgroundOf(cover, style);
  const others = [...PAPER_COLORS, "#FFFFFF"].filter((color) => color !== now);
  return others[Math.floor(random() * others.length)];
}

/** Whether its fonts can be changed: a collage is a mix of its own. */
export const takesFonts = (style: CoverStyle) =>
  style !== "collage" && !isRiffs(style);
/** The fonts it's in, as zine.css names them. */
export const fontsOf = (cover: CoverChoice, style: CoverStyle) =>
  isRiffs(style)
    ? cover.italic
      ? "riff-italic"
      : "classic"
    : (cover.fonts ?? "classic");

/** Which of its words a cover prints. */
export function wordsOn(
  cover: CoverChoice,
  style: CoverStyle
): Record<CoverWords, boolean> {
  const band =
    style === "grid" ||
    (style === "banner" && backgroundOf(cover, style) === NOISE);
  // (it's where the writers would be, without them)
  const corner = style === "riff-band";
  const brief =
    style === "poster" || style === "two-ink" || style === "minimal";
  return {
    name: true,
    title: !band && !drips(style),
    issue: true,
    // (these have room for one of the two)
    date:
      !(
        band ||
        brief ||
        style === "banner" ||
        takesShuffle(style) ||
        (corner && cover.writers)
      ) || !cover.issue,
    writers: !band && !brief && !drips(style),
  };
}

// Fewest photos that make a grid, and the most each template has room for
export const MIN_GRID = 2;
export const MAX_COLLAGE = 6;
const MAX_GRID: Partial<Record<CoverStyle, number>> = {
  grid: 8,
  "framed-grid": 6,
  "full-grid": 8,
  collage: MAX_COLLAGE,
  scrapbook: MAX_COLLAGE,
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
  // Shuffled, any photo can come up
  if (takesShuffle(style) && cover.photoSeed) {
    return shuffled(all, randomFrom(cover.photoSeed)).slice(0, picked.length);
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

// The edge these start with
const EDGES: Partial<Record<CoverStyle, CoverEdge>> = {
  photo: "spine",
  framed: "spine",
  "framed-grid": "spine",
};
export const MATCH_NAME = "name";
/** (a collage or scrapbook goes over its edges) */
export const takesEdge = (style: CoverStyle) => !takesShuffle(style);
export const edgeOf = (cover: CoverChoice, style: CoverStyle): CoverEdge =>
  takesEdge(style) ? (cover.edge ?? EDGES[style] ?? "none") : "none";
/** The edge's color, or MATCH_NAME. */
export const edgeColorOf = (cover: CoverChoice) =>
  cover.edgeColor ?? MATCH_NAME;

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
 * The color the pages inside pick up from the cover: its background, its edge
 * or its name. They're printed in black type, so a dark color won't do.
 */
export const insideColor = (cover: CoverChoice, style: CoverStyle) =>
  [
    backgroundOf(cover, style),
    edgeOf(cover, style) === "none" ? null : edgeColorOf(cover),
    nameColorOf(cover, style),
  ].find(
    (color) =>
      color?.startsWith("#") &&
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
