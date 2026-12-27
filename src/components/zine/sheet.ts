// The size of the paper, from MagCloud's Magazine format (checked December
// 2026, https://www.magcloud.com/formats/details/magazine): the PDF's pages
// are 8.5 x 11 in and are cut down to 8.25 x 10.75 in. The cut takes 1/8 in
// off the top and bottom and 1/4 in off the outer edge; nothing at the spine.
//
// Pages are laid out at real size: 96 CSS pixels are an inch on paper.

import type { TextSize } from "./types";

export const PPI = 96;
export const SHEET = { width: 8.5 * PPI, height: 11 * PPI };
export const BLEED = { top: 12, bottom: 12, outer: 24 };
export const TRIM = {
  width: SHEET.width - BLEED.outer,
  height: SHEET.height - BLEED.top - BLEED.bottom,
};

// Margins of a text page, measured from the edge of the sheet. The inner one
// is the 3/4 in MagCloud asks for when a zine is glued rather than stapled.
export const MARGIN = {
  top: BLEED.top + 60,
  bottom: BLEED.bottom + 68,
  inner: 72,
  outer: BLEED.outer + 52,
};
export const COLUMN_GAP = 24;
export const COLUMN_WIDTH =
  (SHEET.width - MARGIN.inner - MARGIN.outer - COLUMN_GAP) / 2;
export const TEXT_HEIGHT = SHEET.height - MARGIN.top - MARGIN.bottom;

// Type and line height in two columns, and in one wide column
export const TEXT: Record<
  TextSize,
  { type: number; line: number; wideType: number; wideLine: number }
> = {
  small: { type: 12.5, line: 19, wideType: 15, wideLine: 24 },
  standard: { type: 13.5, line: 21, wideType: 16.5, wideLine: 26 },
  large: { type: 15, line: 23, wideType: 18, wideLine: 28 },
};

// Stapled zines are folded from sheets of four pages; glued ones start at 24
export const PAGES_PER_FOLD = 4;
export const MIN_PAGES = 8;
export const MAX_STAPLED = 100;
export const MAX_PAGES = 384;

// MagCloud asks for 300 pixels per inch. Most eyes don't notice down to 200;
// under 110 a photo looks plainly blurry.
export const SOFT_BELOW = 200;
export const BLURRY_BELOW = 110;
