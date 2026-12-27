// The cover templates: what each one needs, and what it starts with.

import { ACCENTS } from "@/components/magazine/book/parts";
import { randomFrom, shuffled, type Random } from "./chance";
import { MIN_PIECES } from "./types";
import type {
  CoverChoice,
  CoverEdge,
  CoverStyle,
  CoverWords,
  Look,
  ZineCoverWords,
  ZinePieceInfo,
} from "./types";

export const NOISE = "noise";
export const DARK_NOISE = "dark-noise";

/** A cover design: what it's made of, and what can be changed about it. */
interface Template {
  label: string;
  // The photos it can't be drawn without
  photos?: "one" | "many";
  // The most photos it has room for, and the most it starts with
  most?: number;
  start?: number;
  // What's behind it to start with; without one, it's all photo
  background?: string;
  // The kinds of Riff's noise it stays readable on
  noises?: string[];
  // The color the name starts out in, "auto" to go by what's behind it.
  // Without one it can't be changed: it's in a band, or cut-out letters.
  name?: string;
  // The edge it starts with; null when it goes over its edges
  edge?: CoverEdge | null;
  // The words it prints besides the name and issue number. One without a date
  // prints it when there's no number.
  words: CoverWords[];
  // Looks thrown together, and can be thrown again
  shuffles?: boolean;
  // Riff's own, always in its fonts
  riffs?: boolean;
  // Which way the name drips, like Riff's logo
  drips?: "down" | "diagonal";
  // A mix of fonts that can't be changed
  ownFonts?: boolean;
}

const EVERY_WORD: CoverWords[] = ["title", "date", "writers"];
const RIFFS = {
  background: "#000000",
  noises: [NOISE, DARK_NOISE],
  riffs: true,
  ownFonts: true,
};

/** Every design, in the order they're listed. */
export const TEMPLATES: Record<CoverStyle, Template> = {
  poster: { label: "Poster", photos: "one", name: "auto", words: ["title"] },
  photo: {
    label: "Shaded",
    photos: "one",
    name: "#EECF01",
    edge: "spine",
    words: EVERY_WORD,
  },
  "two-ink": {
    label: "Two inks",
    photos: "one",
    background: "#EECF01",
    words: ["title"],
  },
  framed: {
    label: "Framed",
    photos: "one",
    background: "#FFFFFF",
    name: "#C01582",
    edge: "spine",
    words: EVERY_WORD,
  },
  minimal: {
    label: "Minimal",
    photos: "one",
    background: "#FFFFFF",
    name: "auto",
    words: ["title"],
  },
  "full-grid": {
    label: "Full page",
    photos: "many",
    most: 8,
    name: "#FFFFFF",
    words: EVERY_WORD,
  },
  grid: { label: "Black band", photos: "many", most: 8, words: [] },
  "framed-grid": {
    label: "Framed grid",
    photos: "many",
    // (a frame has less room)
    start: 4,
    background: "#FFFFFF",
    name: "#C01582",
    edge: "spine",
    words: EVERY_WORD,
  },
  collage: {
    label: "Punk collage",
    photos: "many",
    background: "#EECF01",
    noises: [NOISE],
    edge: null,
    words: ["title", "writers"],
    shuffles: true,
    ownFonts: true,
  },
  scrapbook: {
    label: "Scrapbook",
    photos: "many",
    background: "#FFFFFF",
    edge: null,
    words: ["title", "writers"],
    shuffles: true,
  },
  riff: {
    ...RIFFS,
    label: "Riff",
    name: "auto",
    drips: "down",
    words: ["date"],
  },
  "riff-small": {
    ...RIFFS,
    label: "Riff small",
    name: "auto",
    drips: "down",
    words: ["date"],
  },
  "riff-diagonal": {
    ...RIFFS,
    label: "Riff diagonal",
    name: "auto",
    drips: "diagonal",
    words: ["date"],
  },
  "riff-band": {
    ...RIFFS,
    label: "Riff 2",
    background: NOISE,
    words: ["title", "date"],
  },
  color: {
    label: "Color",
    background: "#00FF66",
    name: "auto",
    words: EVERY_WORD,
  },
  banner: {
    label: "Club banner",
    background: NOISE,
    noises: [NOISE],
    words: ["title", "writers"],
  },
};

/** The designs by what they're made of, as the controls list them. */
export const TEMPLATE_GROUPS = [
  { label: "One photo", photos: "one" },
  { label: "Several photos", photos: "many" },
  { label: "No photo needed", photos: undefined },
].map(({ label, photos }) => ({
  label,
  styles: (Object.keys(TEMPLATES) as CoverStyle[]).filter(
    (style) => TEMPLATES[style].photos === photos
  ),
}));

export const takesOnePhoto = (style: CoverStyle) =>
  TEMPLATES[style].photos === "one";
export const takesPhotos = (style: CoverStyle) =>
  TEMPLATES[style].photos === "many";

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

const isNoise = (background: string) => !background.startsWith("#");
/** The template's background, or null when photos cover all of it. */
export function backgroundOf(
  cover: CoverChoice,
  style: CoverStyle
): string | null {
  const { background: start = null, noises = [] } = TEMPLATES[style];
  const picked = start && cover.backgrounds[style];
  // (the color cover could once be noise)
  return picked && (!isNoise(picked) || noises.includes(picked))
    ? picked
    : start;
}

/** The dark one of two inks. */
export const inkOf = (cover: CoverChoice) =>
  cover.inks?.["two-ink"] ?? "#000000";

/** The color picked for the name, or null when what's behind it decides. */
export function nameColorOf(cover: CoverChoice, style: CoverStyle) {
  const { name = "auto" } = TEMPLATES[style];
  return cover.inks?.[style] ?? (name === "auto" ? null : name);
}

// Papers for the scrapbook and collage
export const PAPER_COLORS = COVER_COLORS.filter(
  ({ label }) => !["Black", "White", "Purple"].includes(label)
).map(({ value }) => value);
/** Another background for a cover that's shuffled, never the one it has. */
export function anotherBackground(
  cover: CoverChoice,
  style: CoverStyle,
  random: Random
): string {
  const now = backgroundOf(cover, style);
  const others = [...PAPER_COLORS, "#FFFFFF"].filter((color) => color !== now);
  return others[Math.floor(random() * others.length)];
}

/** The fonts it's in, as zine.css names them. */
export const fontsOf = (cover: CoverChoice, style: CoverStyle) =>
  TEMPLATES[style].riffs
    ? cover.italic
      ? "riff-italic"
      : "classic"
    : (cover.fonts ?? "classic");

/** Whether a cover prints these words. */
export function prints(
  cover: CoverChoice,
  style: CoverStyle,
  words: CoverWords
): boolean {
  if (words === "name" || words === "issue") return true;
  if (words === "date" && !cover.issue) return true;
  // (on noise, a banner has only its band)
  if (style === "banner" && backgroundOf(cover, style) === NOISE) return false;
  return TEMPLATES[style].words.includes(words);
}

// Fewest photos that make a grid, and the most one has room for
export const MIN_GRID = 2;
export const MAX_GRID = 6;
export const maxPhotos = (style: CoverStyle) =>
  TEMPLATES[style].most ?? MAX_GRID;
// A grid left alone has a photo from each piece, up to MAX_GRID of them, and is
// filled up to a page's worth from inside the pieces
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
  const { start = MAX_GRID, shuffles } = TEMPLATES[style];
  if (cover.photos) {
    // (a picked photo's piece can have been taken out since)
    return cover.photos
      .filter((src) => src === banner || all.includes(src))
      .slice(0, maxPhotos(style));
  }
  const each = pieces.flatMap((p) => p.coverImage ?? inPieces[p.id]?.[0] ?? []);
  const picked = [...new Set(each)].slice(0, start);
  for (const src of all) {
    if (picked.length >= AUTO_ENOUGH) break;
    if (!picked.includes(src)) picked.push(src);
  }
  // Shuffled, any photo can come up
  if (shuffles && cover.photoSeed) {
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

export const MATCH_NAME = "name";
export function edgeOf(cover: CoverChoice, style: CoverStyle): CoverEdge {
  const { edge = "none" } = TEMPLATES[style];
  return edge === null ? "none" : (cover.edge ?? edge);
}
/** The edge's color, or MATCH_NAME. */
export const edgeColorOf = (cover: CoverChoice) =>
  cover.edgeColor ?? MATCH_NAME;

/** How light a color is, from 0 to 1: its relative luminance. */
export function luminance(red: number, green: number, blue: number): number {
  const linear = (part: number) => {
    const c = part / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue);
}
/** The red, green and blue of a color, from 0 to 255. */
export const channels = (color: string) =>
  [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16));
export function lightOf(color: string): number {
  const [red, green, blue] = channels(color);
  return luminance(red, green, blue);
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

// ── Looks: designs dealt out on the first screen ─────────────────────────

// In the order they're dealt, so that neighbors differ
const DEALT: CoverStyle[] = [
  "collage",
  "riff",
  "two-ink",
  "scrapbook",
  "photo",
  "color",
  "full-grid",
  "riff-diagonal",
  "framed",
  "banner",
  "riff-band",
  "grid",
  "poster",
];

const coversOf = (pieces: Pick<ZinePieceInfo, "coverImage">[]) => [
  ...new Set(pieces.flatMap((p) => p.coverImage ?? [])),
];

/** The designs that look good with these pieces' cover photos. */
export function looksFor(
  pieces: Pick<ZinePieceInfo, "coverImage">[],
  banner: string | null
): CoverStyle[] {
  const photos = coversOf(pieces).length;
  return DEALT.filter((style) =>
    style === "banner"
      ? !!banner
      : takesPhotos(style)
        ? photos >= AUTO_ENOUGH
        : !takesOnePhoto(style) || photos > 0
  );
}

/** A look in an address, like "two-ink.3". */
export const lookParam = ({ style, seed }: Look) => `${style}.${seed}`;
export function parseLook(param: string | undefined): Look | null {
  const [style, number] = (param ?? "").split(".");
  const seed = Number(number);
  return Object.hasOwn(TEMPLATES, style) && Number.isInteger(seed) && seed >= 0
    ? { style: style as CoverStyle, seed }
    : null;
}

/** The cover a new zine starts with: the look picked, or what suits it. */
export function firstCover(
  info: ZineCoverWords,
  pieces: Pick<ZinePieceInfo, "coverImage">[],
  look?: Look | null
): CoverChoice {
  const covers = coversOf(pieces);
  const seed = look?.seed ?? 0;
  const style =
    look?.style ??
    (covers.length >= AUTO_ENOUGH
      ? "grid"
      : info.banner
        ? "banner"
        : covers.length
          ? "framed"
          : "color");
  // Any color goes behind these, but black ink needs a light one
  const colored =
    look && ["color", "two-ink", "collage", "scrapbook"].includes(style);
  const colors = PAPER_COLORS.filter(
    (color) => style !== "two-ink" || inkOn(color) === "#000000"
  );
  return {
    style,
    photo: covers[seed % covers.length] ?? null,
    photos: null,
    focus: {},
    backgrounds: colored ? { [style]: colors[seed % colors.length] } : {},
    seed,
    colorSeed: seed,
    writers: true,
    name: info.name,
    title: info.title,
    issue: info.issue,
    date: info.date,
  };
}

/**
 * What a club's zine starts with: each writer's first piece in a list, and
 * with too few writers, the next ones in it.
 */
export function clubStart<T extends Pick<ZinePieceInfo, "author">>(
  pieces: T[]
): T[] {
  const seen = new Set<string>();
  const firsts = pieces.filter(
    ({ author }) => !seen.has(author.id) && seen.add(author.id)
  );
  const others = pieces.filter((piece) => !firsts.includes(piece));
  return [
    ...firsts,
    ...others.slice(0, Math.max(0, MIN_PIECES - firsts.length)),
  ];
}
