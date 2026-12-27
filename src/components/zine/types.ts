import type { PieceKind } from "@/components/magazine/book/classify";

export type ZineSource =
  | { kind: "mine" }
  | { kind: "riff"; id: string }
  | { kind: "club"; id: string };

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
  // Never handed in or published
  draft: boolean;
  author: { id: string; name: string; avatarUrl: string | null };
}

export interface ZinePieceContent {
  id: string;
  currentContent: string;
}

export interface ZineSourceInfo {
  // What the cover and opening note say to start with
  name: string;
  title: string;
  kicker: string;
  note: string;
  pieces: ZinePieceInfo[];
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

export interface CoverChoice {
  style: "color" | "photo" | "framed";
  // A photo's address, or "own" for one picked from this computer
  photo: string | null;
  focus: [number, number];
  accent: number;
  whiteText: boolean;
  writers: boolean;
  name: string;
  title: string;
  kicker: string;
}

export type TextSize = "small" | "standard" | "large";

/** Everything about a zine, as saved in this browser. */
export interface Zine {
  version: 1;
  pieceIds: string[];
  cover: CoverChoice;
  note: string;
  back: string;
  textSize: TextSize;
  pieces: Record<string, PieceChoice>;
}

/** What the controls beside the pages are showing. */
export type Selection =
  | { kind: "zine" }
  | { kind: "cover" }
  | { kind: "back" }
  | { kind: "note" }
  | { kind: "piece"; pieceId: string }
  | { kind: "photo"; pieceId: string; src: string };
