// Sets one piece at a page size: works out its line height and columns,
// hands it to the page-maker (paginate.ts), and tidies a last page that
// would hold only a few lines. Shared by the book on screen and the printed
// zine, which differ only in the size of the page.

import type { PieceFormat } from "./classify";
import type { ImageSizes } from "./imageSizes";
import { paginatePiece, type TextPage } from "./paginate";

// When a piece in one wide column ends with a few lines alone on a last
// page, its type is made a little smaller, a step at a time, until they fit
// on the page before. "A few lines" is at most this share of a page.
const TYPE_STEPS = [0.94, 0.88, 0.82];
const STUB_SHARE = 0.34;
// Space between a piece's headline block and its first lines
const HEADER_GAP = 28;

// How a piece ended up set: in one wide column or two, how tall they are,
// and (one wide column only) its line height and how far its type was
// scaled down to keep a few last lines off a page of their own
export interface PieceSetting {
  columns: 1 | 2;
  columnHeight: number;
  line: number;
  type: number;
}

export interface LaidPiece {
  pages: TextPage[];
  setting: PieceSetting;
  // Room the headline takes above the first columns, in whole lines
  headlineHeight: number;
}

export function layOutPiece({
  source,
  format,
  column,
  span,
  textHeight,
  line: twoColumnLine,
  wideLine,
  headline,
  imageSizes,
  after,
}: {
  source: HTMLElement;
  format: PieceFormat;
  // Hidden elements one column and one text-block wide, to measure in
  column: HTMLElement;
  span: HTMLElement;
  // Height of the page between its margins
  textHeight: number;
  // Line height in two columns, and in one wide one
  line: number;
  wideLine: number;
  // Height of the headline above the piece's first columns; null when the
  // piece opens on a page of its own instead
  headline: number | null;
  imageSizes: ImageSizes;
  // A last block after the writing
  after?: HTMLElement;
}): LaidPiece {
  const { columns } = format;
  column.classList.toggle("mb-col-wide", columns === 1);

  // Lays the piece out with its type at a given scale (1 is full size;
  // only a piece in one wide column is ever scaled)
  const layOut = (type: number) => {
    const line = columns === 1 ? Math.round(wideLine * type) : twoColumnLine;
    // A whole number of that piece's lines
    const pieceHeight = Math.floor(textHeight / line) * line;
    column.style.setProperty("--mb-col-h", `${pieceHeight}px`);
    column.style.setProperty("--mb-wide-line", `${line}px`);
    column.style.setProperty("--mb-type", String(type));

    // Rounded up to whole lines, so the columns under the headline sit on
    // the line grid
    const headlineHeight =
      headline === null ? 0 : Math.ceil((headline + HEADER_GAP) / line) * line;

    const ending = document.createElement("span");
    ending.className = "mb-endmark";
    ending.setAttribute("aria-hidden", "true");

    const pages = paginatePiece({
      source,
      columnMeasurer: column,
      spanMeasurer: span,
      columnHeight: pieceHeight,
      firstColumnHeight: pieceHeight - headlineHeight,
      lineHeight: line,
      format,
      imageSizes,
      ending,
      after,
    });
    return { pages, line, pieceHeight, headlineHeight, type };
  };

  // Whether the piece's last page holds only a few lines of text.
  // (Measured straight after laying out, at that layout's type size.)
  const endsOnStub = (laid: ReturnType<typeof layOut>) => {
    const last = laid.pages.at(-1);
    if (laid.pages.length < 2 || !last || last.plate) return false;
    if (last.sections.some((s) => s.spanner || s.aside)) return false;
    column.replaceChildren(...last.sections.flatMap((s) => s.columns[0]));
    const taken = column.getBoundingClientRect().height;
    column.replaceChildren();
    return taken <= laid.pieceHeight * STUB_SHARE;
  };

  let laid = layOut(1);
  if (columns === 1 && endsOnStub(laid)) {
    for (const type of TYPE_STEPS) {
      const smaller = layOut(type);
      if (smaller.pages.length < laid.pages.length) {
        laid = smaller;
        break;
      }
    }
  }

  column.classList.remove("mb-col-wide");
  column.style.removeProperty("--mb-col-h");
  column.style.removeProperty("--mb-wide-line");
  column.style.removeProperty("--mb-type");
  return {
    pages: laid.pages,
    setting: {
      columns,
      columnHeight: laid.pieceHeight,
      line: laid.line,
      type: laid.type,
    },
    headlineHeight: laid.headlineHeight,
  };
}
