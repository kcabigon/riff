import type { PieceKind } from "@/components/magazine/book/classify";

export type ZineSource =
  | { kind: "mine" }
  | { kind: "riff"; id: string }
  | { kind: "club"; id: string };

/** Fewest pieces a zine is made of. */
export const MIN_PIECES = 3;
/** Most pieces whose writing is asked for in one go. */
export const PIECES_AT_ONCE = 100;

export const sourcePath = (source: ZineSource): string[] =>
  source.kind === "mine" ? ["mine"] : [source.kind, source.id];

/** A piece as the picker lists it, without its writing. */
export interface ZinePieceInfo {
  id: string;
  title: string;
  subtitle: string | null;
  coverImage: string | null;
  wordCount: number;
  readLengthMin: number;
  riffTitle: string | null;
  date: string;
  author: { id: string; name: string; avatarUrl: string | null };
}

export interface ZinePieceContent {
  id: string;
  currentContent: string;
}

/** What a cover says to start with. */
export interface ZineCoverWords {
  name: string;
  title: string;
  issue: string;
  date: string;
  // The club's banner image, when the source has a club with one
  banner: string | null;
}

export interface ZineSourceInfo extends ZineCoverWords {
  // The opening note to start with
  note: string;
  pieces: ZinePieceInfo[];
}

/** A piece as covers show it. */
export type ZineShelfPiece = Pick<
  ZinePieceInfo,
  "id" | "title" | "coverImage" | "author"
>;

/** Something on the first screen to make a zine from. */
export interface ZineShelfItem {
  source: ZineSource;
  words: ZineCoverWords;
  pieceIds: string[];
}

export interface ZineShelf {
  sources: ZineShelfItem[];
  pieces: Record<string, ZineShelfPiece>;
  sample: ZineCoverWords;
}

// ── What a person can change ─────────────────────────────────────────────

/** Where a photo goes. "group" shares a full page with others of its piece. */
export type PhotoPlace = "auto" | "text" | "wide" | "page" | "group" | "hide";

export interface PhotoChoice {
  place?: PhotoPlace;
  // A full-page photo fills the page (cropped) or is shown whole
  whole?: boolean;
  // The point kept in view when a photo is cropped, in percent
  focus?: [number, number];
}

/**
 * How a piece opens: its cover photo over a whole page, the photo above the
 * title, the title on a page of color, or straight into the text.
 */
export type Opener = "photo" | "banner" | "color" | "none";

export interface PieceChoice {
  opener?: Opener;
  // Overrides the page-maker's guess at what kind of piece it is
  kind?: PieceKind;
  accent?: number;
  // Photos by address
  photos?: Record<string, PhotoChoice>;
}

/**
 * The cover's templates (ZineCover.tsx), as listed in covers.ts. "poster" and
 * "two-ink" take after the picture covers of old magazines; "grid" and "banner" carry the black band of Riff's volume covers.
 */
export type CoverStyle =
  | "color"
  | "poster"
  | "photo"
  | "two-ink"
  | "framed"
  | "minimal"
  | "grid"
  | "framed-grid"
  | "full-grid"
  | "collage"
  | "scrapbook"
  | "riff"
  | "riff-small"
  | "riff-diagonal"
  | "riff-band"
  | "banner";

/** The font combinations (fonts.ts). */
export type CoverFonts =
  | "classic"
  | "bold"
  | "modern"
  | "elegant"
  | "typewriter";

export type CoverEdge = "none" | "spine" | "border";

export interface CoverChoice {
  style: CoverStyle;
  // The one photo of the templates that take one: its address, or "own" for
  // one picked from this computer
  photo: string | null;
  // The photos of a grid, in order; null leaves them to Riff
  photos: string[] | null;
  // The point kept in view in each cropped photo, by address (or "own")
  focus: Record<string, [number, number]>;
  // What's behind each template once it's been changed: any color, as #RRGGBB,
  // "noise" or "dark-noise"
  backgrounds: Partial<Record<CoverStyle, string>>;
  // The color of the name once it's picked, or the dark one of two inks
  inks?: Partial<Record<CoverStyle, string>>;
  // Left out, it's "classic"
  fonts?: CoverFonts;
  // Riff's own covers are in Riff's fonts, upright or italic
  italic?: boolean;
  // Color down the spine side or all around; left out, it's up to the template
  edge?: CoverEdge;
  // Its color, or "name" to match the name; left out, up to the template
  edgeColor?: string;
  // For the covers that can be shuffled: the arrangement, which photos (until
  // some are picked) and the colors, each a number to start its chance from
  seed?: number;
  photoSeed?: number;
  colorSeed?: number;
  writers: boolean;
  name: string;
  title: string;
  issue: string;
  date: string;
}

/**
 * A cover design as the first screen deals it: the number varies its color,
 * photo and arrangement. A zine started from one opens with the same cover.
 */
export interface Look {
  style: CoverStyle;
  seed: number;
}

export type BackPaper = "dark-noise" | "noise" | "white";

export type TextSize = "small" | "standard" | "large";

/** Everything about a zine, as saved in this browser. */
export interface Zine {
  version: 2;
  pieceIds: string[];
  cover: CoverChoice;
  note: string;
  back: BackPaper;
  textSize: TextSize;
  pieces: Record<string, PieceChoice>;
  // The photos its cover last showed, for the first screen: it doesn't have
  // the ones inside pieces to work them out from
  shown?: string[];
  // When it was last worked on
  savedAt?: number;
  // When its host said it's done; without it, it's a draft
  finishedAt?: number;
  // What its cover said when it was copied from another, to tell them apart
  // until the words change
  copyOf?: string;
}

/** The part of the front cover its controls are showing. */
export type CoverTab = "design" | "photos" | "colors" | "words";

/** The words on the front cover that can be clicked to change them. */
export type CoverWords = CoverText | "writers";
/** The ones that are typed in. */
export type CoverText = "name" | "title" | "issue" | "date";

/** What the controls beside the pages are showing. */
export type Selection =
  | { kind: "zine" }
  // (with what was clicked on it, if anything was)
  | { kind: "cover"; tab?: CoverTab; words?: CoverWords; src?: string }
  | { kind: "back" }
  | { kind: "note" }
  | { kind: "piece"; pieceId: string }
  | { kind: "photo"; pieceId: string; src: string };
