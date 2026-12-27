import type { TextPage } from "@/components/magazine/book/paginate";
import type { PrintedPiece } from "@/components/magazine/book/parts";
import { MIN_PAGES, PAGES_PER_FOLD } from "./sheet";
import type { Opener } from "./types";

// Most pieces listed on one contents page
const CONTENTS_ROWS = 9;

export type ZinePage =
  | { kind: "cover"; key: string }
  | { kind: "note"; key: string }
  | { kind: "credits"; key: string }
  | {
      kind: "contents";
      key: string;
      items: PrintedPiece[];
      // Where the first of them sits in the zine
      from: number;
    }
  | {
      // Turns a piece's opening onto a left-hand page, or fills out the last
      // sheet: a line from a piece, the title to come, or plain color
      kind: "filler";
      key: string;
      index: number;
      quote: { text: string; piece: PrintedPiece } | null;
      next: PrintedPiece | null;
    }
  | { kind: "opener"; key: string; piece: PrintedPiece; index: number }
  | {
      kind: "text";
      key: string;
      piece: PrintedPiece;
      index: number;
      text: TextPage;
      first: boolean;
    }
  | { kind: "back"; key: string };

/**
 * The zine's pages in order. The first is the front cover, a right-hand
 * page, so left-hand pages have odd positions; the last is the back cover.
 * The count always comes to a multiple of four, as folding needs.
 */
export function buildPages({
  pieces,
  layouts,
  openerOf,
  quoteOf,
  hasNote,
}: {
  pieces: PrintedPiece[];
  layouts: Record<string, TextPage[]>;
  openerOf: (piece: PrintedPiece) => Opener;
  quoteOf: (piece: PrintedPiece) => string | null;
  hasNote: boolean;
}): ZinePage[] {
  const list: ZinePage[] = [{ kind: "cover", key: "cover" }];
  // Without an opening note the credits go inside the front cover, so the
  // contents still face the first piece's turn
  if (!hasNote) list.push({ kind: "credits", key: "credits" });
  const count = Math.max(1, Math.ceil(pieces.length / CONTENTS_ROWS));
  for (let n = 0; n < count; n++) {
    const from = Math.floor((n * pieces.length) / count);
    const to = Math.floor(((n + 1) * pieces.length) / count);
    list.push({
      kind: "contents",
      key: `contents-${n}`,
      items: pieces.slice(from, to),
      from,
    });
  }
  if (hasNote) list.push({ kind: "note", key: "note" });

  const quoted = new Set<string>();
  pieces.forEach((piece, index) => {
    if (openerOf(piece) !== "none") {
      // A piece's opening page is always a left-hand page
      if (list.length % 2 === 0) {
        const before = pieces[index - 1];
        const text = before ? quoteOf(before) : null;
        if (text && before) quoted.add(before.id);
        list.push({
          kind: "filler",
          key: `filler-${piece.id}`,
          index: text ? index - 1 : index,
          quote: text && before ? { text, piece: before } : null,
          next: piece,
        });
      }
      list.push({ kind: "opener", key: `opener-${piece.id}`, piece, index });
    }
    (layouts[piece.id] ?? []).forEach((text, n) =>
      list.push({
        kind: "text",
        key: `text-${piece.id}-${n}`,
        piece,
        index,
        text,
        first: n === 0,
      })
    );
  });

  // Fill out the last sheet, leaving one page for the back cover
  let credits = hasNote;
  while (
    (list.length + 1) % PAGES_PER_FOLD !== 0 ||
    list.length + 1 < MIN_PAGES
  ) {
    if (credits) {
      credits = false;
      list.push({ kind: "credits", key: "credits" });
      continue;
    }
    const index = pieces.findIndex((p) => !quoted.has(p.id) && !!quoteOf(p));
    const piece = pieces[index];
    if (piece) quoted.add(piece.id);
    list.push({
      kind: "filler",
      key: `end-${list.length}`,
      index: piece ? index : list.length,
      quote: piece ? { text: quoteOf(piece) ?? "", piece } : null,
      next: null,
    });
  }
  list.push({ kind: "back", key: "back" });
  return list;
}
