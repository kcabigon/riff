"use client";

import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import Image from "next/image";
import Link from "next/link";
import { useEditor, EditorContent } from "@tiptap/react";
import { getSharedExtensions } from "@/components/editor/extensions/sharedExtensions";
// integration: antenna
import { ANTENNA_NODE } from "@/integrations/antenna";
import Avatar from "@/components/shared/Avatar";
import PieceReader from "@/components/read/PieceReader";
import type { CommentAuthor } from "@/types";
import type { MagazineIssueData, MagazinePiece } from "../MagazineIssue";
import { fitToWidth, fitUntil } from "../fitText";
import BookComments from "./BookComments";
import {
  KINDS,
  classify,
  type Classification,
  type PieceKind,
} from "./classify";
import { paginatePiece, type TextPage } from "./paginate";
import "./book.css";

// One accent per piece, in order (the same rotation as the scrolling view)
const ACCENTS = ["#00FF66", "#01EFFC", "#EECF01", "#FF6B35"];
const accentOf = (index: number) => ACCENTS[index % ACCENTS.length];

// The page: a tall magazine page of ONE size, whatever the window. A smaller
// window shows the same pages smaller (the whole book is scaled down), the
// way a printed magazine looks from further away; the text is never re-set
// into narrower columns.
const BAR_HEIGHT = 56;
// Room kept clear above and below the book, and beside it for the arrows
const BOOK_MARGIN_Y = 28;
const BOOK_MARGIN_X = 88;
// Sized so a full-screen laptop window shows it as it is (no shrinking)
const PAGE_HEIGHT = 748;
// A big monitor may enlarge it this much, no further
const MAX_SCALE = 1.3;
const MIN_SCALE = 0.2;
// Width to height of a page (US letter is 0.77)
const PAGE_ASPECT = 0.78;
// These match book.css
const MARGIN_TOP = 56;
const MARGIN_BOTTOM = 64;
const MARGIN_INNER = 56;
const MARGIN_OUTER = 44;
const COLUMN_GAP = 24;
const LINE_HEIGHT = 21;
// A piece set in one wide column has larger type on a taller line
const WIDE_LINE_HEIGHT = 24;
// When such a piece ends with a few lines alone on a last page, its type is
// made a little smaller, a step at a time, until they fit on the page
// before. "A few lines" is at most this share of a page.
const TYPE_STEPS = [0.94, 0.88, 0.82];
const STUB_SHARE = 0.34;
// Space between a piece's headline block and its first lines
const HEADER_GAP = 28;

// How long a page takes to turn; matches mb-turn in book.css
const TURN_MS = 800;
const WHEEL_COOLDOWN_MS = 900;
const WHEEL_THRESHOLD = 24;
// How long a piece's last page must stay open before it counts as read
const READ_DWELL_MS = 1500;
// Most writers shown on the cover
const MAX_COVER_LINES = 8;
// The cover's club name is never shrunk below this share of the size at
// which its longest word fits, and the contents rows never below this share
// of their size: past that, writers come off the cover and the contents get
// another page
const MASTHEAD_FLOOR = 0.6;
const CONTENTS_FLOOR = 0.75;
// The contents page: room taken by its heading, and by one piece's row
const CONTENTS_HEAD = 132;
const CONTENTS_ROW = 96;
// Height of a page in the page strip
const THUMB_HEIGHT = 132;
// Give up waiting on a photo's size after this long and lay out without it
const IMAGE_WAIT_MS = 6000;

const twoDigits = (n: number) => String(n).padStart(2, "0");

interface PageSize {
  width: number;
  height: number;
}

// How a piece ended up set: in one wide column or two, how tall they are,
// and (one wide column only) its line height and how far its type was
// scaled down to keep a few last lines off a page of their own
interface PieceSetting {
  columns: 1 | 2;
  columnHeight: number;
  line: number;
  type: number;
}

const PAGE_SIZE: PageSize = {
  width: Math.round(PAGE_HEIGHT * PAGE_ASPECT),
  height: PAGE_HEIGHT,
};

// How much the book is shrunk (or, on a big monitor, enlarged) to fit
function scaleFor(windowWidth: number, windowHeight: number): number {
  // (never less than a fifth: in a window too short for anything, a scale
  // of zero or below would hide the book or turn it upside down)
  return Math.max(
    MIN_SCALE,
    Math.min(
      MAX_SCALE,
      (windowHeight - BAR_HEIGHT - BOOK_MARGIN_Y * 2) / PAGE_SIZE.height,
      (windowWidth - BOOK_MARGIN_X * 2) / (PAGE_SIZE.width * 2)
    )
  );
}

type Page =
  | { kind: "cover"; key: string }
  | {
      kind: "contents";
      key: string;
      // The pieces listed on this page, and where the first sits in the issue
      items: MagazinePiece[];
      from: number;
      // The second of two contents pages (a long issue fills both)
      continued: boolean;
    }
  | { kind: "prompt"; key: string }
  | { kind: "colophon"; key: string }
  | {
      // The right-hand page before a piece's opener, when the piece before
      // it ended on a left-hand page
      kind: "filler";
      key: string;
      index: number;
      // A line pulled from the piece that just ended, or failing that, a
      // look ahead to the piece about to open
      quote: { text: string; piece: MagazinePiece } | null;
      next: MagazinePiece;
    }
  | { kind: "opener"; key: string; piece: MagazinePiece; index: number }
  | {
      kind: "text";
      key: string;
      piece: MagazinePiece;
      index: number;
      text: TextPage;
      // The piece's first and last pages of text
      first: boolean;
      last: boolean;
    };

// A pull quote longer than this is too long to set large on a page
const QUOTE_MAX_LENGTH = 180;

/** The shortest pull quote the writer marked in a piece, if any. */
function pullQuoteOf(content: string): string | null {
  const parsed = new DOMParser().parseFromString(content, "text/html");
  const quotes = [...parsed.querySelectorAll("blockquote")]
    .map((quote) => quote.textContent?.replace(/\s+/g, " ").trim() ?? "")
    .filter((text) => text.length > 0 && text.length <= QUOTE_MAX_LENGTH)
    .sort((a, b) => a.length - b.length);
  return quotes[0] ?? null;
}

/** The read-only editor, unseen: the source of a piece's rendered blocks. */
function PieceSource({
  piece,
  onReady,
}: {
  piece: MagazinePiece;
  onReady: (pieceId: string, content: HTMLElement) => void;
}) {
  const editor = useEditor({
    immediatelyRender: false,
    // integration: antenna (a different way to present the pieces)
    extensions: getSharedExtensions({ exclude: [ANTENNA_NODE] }),
    content: piece.content,
    editable: false,
  });
  useEffect(() => {
    if (!editor) return;
    // The view's element exists once EditorContent has mounted it
    const frame = requestAnimationFrame(() =>
      onReady(piece.id, editor.view.dom as HTMLElement)
    );
    return () => cancelAnimationFrame(frame);
  }, [editor, piece.id, onReady]);
  return editor ? <EditorContent editor={editor} /> : null;
}

/** A column of a text page, filled with the blocks the page-maker gave it. */
function Blocks({
  nodes,
  className,
  style,
}: {
  nodes: HTMLElement[];
  className: string;
  style?: CSSProperties;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Left alone when nothing changed, so a reader's text selection survives
    const same =
      el.childNodes.length === nodes.length &&
      nodes.every((node, index) => el.childNodes[index] === node);
    if (!same) el.replaceChildren(...nodes);
  });
  return <div ref={ref} className={className} style={style} />;
}

function Byline({ piece }: { piece: MagazinePiece }) {
  return (
    <div className="mb-byline">
      <Avatar
        user={{
          id: piece.author.id,
          name: piece.author.name,
          username: null,
          avatarUrl: piece.author.avatarUrl,
        }}
        size={32}
      />
      <p>
        By <strong>{piece.author.name}</strong>
        <span className="mb-dot">·</span>
        {piece.readLengthMin} min read
      </p>
    </div>
  );
}

/** A word longer than this may break across two lines, so it is never the one */
const HIT_MAX_LETTERS = 12;

/** A letter or number with the marks on it (an accent, a vowel sign) */
const LETTER = /[\p{L}\p{N}]\p{M}*/gu;
/** A word between what is not part of it; marks can end a word, never start one */
const WORD_EDGES = /^([^\p{L}\p{N}]*)(.*?)([^\p{L}\p{N}\p{M}]*)$/u;

/**
 * A piece's title with one word on the brush-stroke highlight in the piece's
 * color: the longest word (the last of them, on a tie), which is usually the
 * one that carries the title. Punctuation around the word stays outside the
 * stroke; accents and vowel signs stay with their letters. A one-word or very
 * short title, or one whose longest word is too long to highlight, is left
 * plain.
 */
function Title({ text }: { text: string }) {
  const words = text.split(/(\s+)/);
  const lengths = words.map(
    (w) => [...(w.match(LETTER) ?? []).join("")].length
  );
  const longest = Math.max(...lengths);
  const hit = lengths.lastIndexOf(longest);
  if (
    words.filter((w) => w.trim()).length < 2 ||
    longest < 4 ||
    longest > HIT_MAX_LETTERS
  ) {
    return text;
  }
  const [, before, word, after] = words[hit].match(WORD_EDGES) ?? [];
  return (
    <>
      {words.slice(0, hit).join("")}
      {before}
      <span className="mb-hit">{word}</span>
      {after}
      {words.slice(hit + 1).join("")}
    </>
  );
}

/** The headline block above a piece's first columns (pieces with a photo). */
function Headline({ piece, index }: { piece: MagazinePiece; index: number }) {
  return (
    <header className="mb-headline">
      <p className="mb-kicker">No. {twoDigits(index + 1)}</p>
      <h2>
        <Title text={piece.title || "Untitled"} />
      </h2>
      {piece.subtitle && <p className="mb-deck">{piece.subtitle}</p>}
      <Byline piece={piece} />
    </header>
  );
}

export default function MagazineBook({
  issue,
  currentUser,
}: {
  issue: MagazineIssueData;
  currentUser: CommentAuthor;
}) {
  const { pieces } = issue;
  const masthead = issue.clubName ?? "Riff";
  const volume = issue.volumeNumber
    ? `Volume ${twoDigits(issue.volumeNumber)}`
    : null;
  const headline = issue.riffTitle || issue.title;
  // Everyone with a piece in the issue, once each, in the order they appear
  const writers = useMemo(
    () => [...new Map(pieces.map((p) => [p.author.id, p.author])).values()],
    [pieces]
  );

  // ── Page size ──────────────────────────────────────────────────────────
  // Set once the browser is here (the server draws no pages); it never
  // changes after that, so resizing the window lays nothing out again
  const [size, setSize] = useState<PageSize | null>(null);
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const fit = () => setScale(scaleFor(window.innerWidth, window.innerHeight));
    setSize(PAGE_SIZE);
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  const columnWidth = size
    ? (size.width - MARGIN_INNER - MARGIN_OUTER - COLUMN_GAP) / 2
    : 0;
  // A whole number of lines, so columns end on a line
  const columnHeight = size
    ? Math.floor((size.height - MARGIN_TOP - MARGIN_BOTTOM) / LINE_HEIGHT) *
      LINE_HEIGHT
    : 0;

  // ── Sources: each piece's rendered blocks, photo sizes, fonts ──────────
  const [sources, setSources] = useState<Record<string, HTMLElement>>({});
  const handleSource = useCallback((pieceId: string, content: HTMLElement) => {
    setSources((prev) =>
      prev[pieceId] === content ? prev : { ...prev, [pieceId]: content }
    );
  }, []);
  const sourcesReady = pieces.every((p) => sources[p.id]);

  const [imageSizes, setImageSizes] = useState<Map<
    string,
    { width: number; height: number }
  > | null>(null);
  useEffect(() => {
    if (!sourcesReady) return;
    let cancelled = false;
    const srcs = new Set<string>();
    for (const piece of pieces) {
      sources[piece.id]
        .querySelectorAll("img")
        .forEach((img) => srcs.add(img.getAttribute("src") ?? ""));
    }
    srcs.delete("");
    const sizes = new Map<string, { width: number; height: number }>();
    const loads = [...srcs].map(
      (src) =>
        new Promise<void>((resolve) => {
          const img = new window.Image();
          img.onload = () => {
            sizes.set(src, {
              width: img.naturalWidth,
              height: img.naturalHeight,
            });
            resolve();
          };
          img.onerror = () => resolve();
          img.src = src;
        })
    );
    const giveUp = new Promise<void>((resolve) =>
      window.setTimeout(resolve, IMAGE_WAIT_MS)
    );
    Promise.race([Promise.all(loads), giveUp])
      .then(() => document.fonts?.ready)
      .catch(() => undefined)
      .then(() => {
        if (!cancelled) setImageSizes(sizes);
      });
    return () => {
      cancelled = true;
    };
  }, [sourcesReady, pieces, sources]);

  // ── What kind of piece each one is (classify.ts) ───────────────────────
  // Worked out from what the writer typed.
  const guesses = useMemo(() => {
    const found: Record<string, Classification> = {};
    if (!sourcesReady) return found;
    for (const piece of pieces) found[piece.id] = classify(sources[piece.id]);
    return found;
  }, [sourcesReady, pieces, sources]);
  const kindOf = useCallback(
    (pieceId: string): PieceKind => guesses[pieceId]?.kind ?? "prose",
    [guesses]
  );

  // ── Layout: deal every piece onto pages ────────────────────────────────
  const columnMeasurer = useRef<HTMLDivElement>(null);
  const spanMeasurer = useRef<HTMLDivElement>(null);
  const headlineMeasurers = useRef<Record<string, HTMLDivElement | null>>({});
  // Height of each piece's headline block, in whole lines
  const [headHeights, setHeadHeights] = useState<Record<string, number>>({});
  // How each piece is set: in one wide column or two, and how tall they are
  const [formats, setFormats] = useState<Record<string, PieceSetting>>({});
  const [layouts, setLayouts] = useState<Record<string, TextPage[]> | null>(
    null
  );

  useLayoutEffect(() => {
    const column = columnMeasurer.current;
    const span = spanMeasurer.current;
    if (!size || !imageSizes || !sourcesReady || !column || !span) return;
    const next: Record<string, TextPage[]> = {};
    const heads: Record<string, number> = {};
    const set: Record<string, PieceSetting> = {};
    pieces.forEach((piece) => {
      // One wide column or two, by what the piece is made of
      const format =
        guesses[piece.id]?.format ?? KINDS[kindOf(piece.id)].format;
      const { columns } = format;
      column.classList.toggle("mb-col-wide", columns === 1);

      // Lays the piece out with its type at a given scale (1 is full size;
      // only a piece in one wide column is ever scaled)
      const layOut = (type: number) => {
        const line =
          columns === 1 ? Math.round(WIDE_LINE_HEIGHT * type) : LINE_HEIGHT;
        // A whole number of that piece's lines
        const pieceHeight =
          Math.floor((size.height - MARGIN_TOP - MARGIN_BOTTOM) / line) * line;
        column.style.setProperty("--mb-col-h", `${pieceHeight}px`);
        column.style.setProperty("--mb-wide-line", `${line}px`);
        column.style.setProperty("--mb-type", String(type));

        // A piece with a photo carries its headline above its first columns
        // (rounded up to whole lines, so those columns sit on the line grid)
        const headlineHeight = piece.coverImage
          ? Math.ceil(
              ((headlineMeasurers.current[piece.id]?.offsetHeight ?? 0) +
                HEADER_GAP) /
                line
            ) * line
          : 0;

        const ending = document.createElement("span");
        ending.className = "mb-endmark";
        ending.setAttribute("aria-hidden", "true");
        const after = document.createElement("p");
        after.className = "mb-after";
        // Turns commenting on (handled by the book's click listener); the
        // link itself goes to the read page, for a reader without scripts
        const link = document.createElement("a");
        link.href = `/read/${piece.id}?riff=${issue.riffId}`;
        link.dataset.mbComment = "";
        link.textContent = "Comment on this piece";
        after.appendChild(link);

        const textPages = paginatePiece({
          source: sources[piece.id],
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
        return { textPages, line, pieceHeight, headlineHeight, type };
      };

      // Whether the piece's last page holds only a few lines of text.
      // (Measured straight after laying out, at that layout's type size.)
      const endsOnStub = (laid: ReturnType<typeof layOut>) => {
        const last = laid.textPages.at(-1);
        if (laid.textPages.length < 2 || !last || last.plate) return false;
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
          if (smaller.textPages.length < laid.textPages.length) {
            laid = smaller;
            break;
          }
        }
      }
      next[piece.id] = laid.textPages;
      heads[piece.id] = laid.headlineHeight;
      set[piece.id] = {
        columns,
        columnHeight: laid.pieceHeight,
        line: laid.line,
        type: laid.type,
      };
    });
    column.classList.remove("mb-col-wide");
    column.style.removeProperty("--mb-col-h");
    column.style.removeProperty("--mb-wide-line");
    column.style.removeProperty("--mb-type");
    setLayouts(next);
    setHeadHeights(heads);
    setFormats(set);
  }, [
    size,
    imageSizes,
    sourcesReady,
    pieces,
    sources,
    issue.riffId,
    kindOf,
    guesses,
  ]);

  // How many pieces the contents page lists comfortably at this page size
  const contentsRows = size
    ? Math.max(
        3,
        Math.floor(
          (size.height - MARGIN_TOP - MARGIN_BOTTOM - CONTENTS_HEAD) /
            CONTENTS_ROW
        )
      )
    : Infinity;

  // What measuring the cover and contents has asked for at this page size:
  // more contents pages than the first guess, fewer writers on the cover
  const fitKey = size ? `${size.width}x${size.height}:${pieces.length}` : "";
  const [asked, setAsked] = useState({
    key: "",
    moreContents: 0,
    coverLines: MAX_COVER_LINES,
  });
  const tuned =
    asked.key === fitKey
      ? asked
      : { key: fitKey, moreContents: 0, coverLines: MAX_COVER_LINES };
  // Contents pages: as many as the list needs, never more than one a piece
  const contentsPages = Math.max(
    1,
    Math.min(
      pieces.length,
      Math.ceil(pieces.length / contentsRows) + tuned.moreContents
    )
  );

  // ── The pages, in order. Left-hand pages have odd positions. ───────────
  const pages = useMemo<Page[]>(() => {
    const list: Page[] = [{ kind: "cover", key: "cover" }];
    // The contents: one page, or a long issue's list dealt evenly over
    // several. An odd number is followed by the prompt page, so the first
    // piece can open on a left-hand page; with an even number the prompt is
    // left to the cover.
    for (let n = 0; n < contentsPages; n++) {
      // Dealt evenly: no page more than one piece longer than another
      const from = Math.floor((n * pieces.length) / contentsPages);
      const to = Math.floor(((n + 1) * pieces.length) / contentsPages);
      list.push({
        kind: "contents",
        key: n === 0 ? "contents" : `contents-${n + 1}`,
        items: pieces.slice(from, to),
        from,
        continued: n > 0,
      });
    }
    if (contentsPages % 2 === 1) list.push({ kind: "prompt", key: "prompt" });
    if (!layouts) return list;
    pieces.forEach((piece, index) => {
      // Every piece opens on a left-hand page
      if (list.length % 2 === 0) {
        const before = pieces[index - 1];
        const text = before ? pullQuoteOf(before.content) : null;
        list.push({
          kind: "filler",
          key: `filler-${piece.id}`,
          index: text ? index - 1 : index,
          quote: text && before ? { text, piece: before } : null,
          next: piece,
        });
      }
      list.push({ kind: "opener", key: `opener-${piece.id}`, piece, index });
      const text = layouts[piece.id] ?? [];
      text.forEach((page, n) => {
        list.push({
          kind: "text",
          key: `text-${piece.id}-${n}`,
          piece,
          index,
          text: page,
          first: n === 0,
          last: n === text.length - 1,
        });
      });
    });
    list.push({ kind: "colophon", key: "colophon" });
    return list;
  }, [layouts, pieces, contentsPages]);

  // Spread 0 is the cover alone on the right; spread n holds pages 2n - 1
  // (left) and 2n (right)
  const spreadCount = Math.ceil((pages.length + 1) / 2);
  const [spread, setSpread] = useState(0);
  const shown = Math.min(spread, spreadCount - 1);
  const [turn, setTurn] = useState<{
    from: number;
    to: number;
    id: number;
  } | null>(null);
  const turnCount = useRef(0);

  const turnTo = useCallback(
    (target: number) => {
      const to = Math.max(0, Math.min(spreadCount - 1, target));
      if (to === shown) return;
      turnCount.current += 1;
      setTurn({ from: shown, to, id: turnCount.current });
      setSpread(to);
    },
    [shown, spreadCount]
  );

  const spreadOfPage = (pageIndex: number) => Math.ceil(pageIndex / 2);
  const openPiece = useCallback(
    (pieceId: string) => {
      const at = pages.findIndex(
        (p) => p.kind === "opener" && p.piece.id === pieceId
      );
      if (at >= 0) turnTo(spreadOfPage(at));
    },
    [pages, turnTo]
  );

  // Keys
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target?.closest("input, textarea, [contenteditable='true']") ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey
      ) {
        return;
      }
      if (event.key === "ArrowRight" || event.key === "PageDown") {
        event.preventDefault();
        turnTo(shown + 1);
      } else if (event.key === "ArrowLeft" || event.key === "PageUp") {
        event.preventDefault();
        turnTo(shown - 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shown, turnTo]);

  // Trackpad swipe or wheel
  const rootRef = useRef<HTMLDivElement>(null);
  const lastWheel = useRef(0);
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const onWheel = (event: WheelEvent) => {
      // Only over the book itself: not a comment pop-up or the page strip
      if (!(event.target as HTMLElement | null)?.closest?.(".mb-stage")) return;
      const amount =
        Math.abs(event.deltaX) > Math.abs(event.deltaY)
          ? event.deltaX
          : event.deltaY;
      if (Math.abs(amount) < WHEEL_THRESHOLD) return;
      const now = Date.now();
      if (now - lastWheel.current < WHEEL_COOLDOWN_MS) return;
      lastWheel.current = now;
      turnTo(shown + (amount > 0 ? 1 : -1));
    };
    root.addEventListener("wheel", onWheel, { passive: true });
    return () => root.removeEventListener("wheel", onWheel);
  }, [shown, turnTo]);

  // ── The page turn ──────────────────────────────────────────────────────
  // The new spread is already in place underneath. On top: the page being
  // turned (old page on its front, the new facing page on its back) rotating
  // about the spine, and the old page on the far side until it's covered.
  const pageRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const bookRef = useRef<HTMLDivElement>(null);
  // A still copy of a page, for the turn and the page strip
  const copyOfPage = useCallback((pageIndex: number): HTMLElement | null => {
    const el = pageRefs.current[pageIndex];
    if (!el) return null;
    const copy = el.cloneNode(true) as HTMLElement;
    copy.querySelectorAll("[id]").forEach((n) => n.removeAttribute("id"));
    copy.querySelectorAll("iframe").forEach((n) => n.removeAttribute("src"));
    copy.classList.add("mb-page-copy");
    return copy;
  }, []);
  const stillRef = useRef<HTMLDivElement>(null);
  const frontRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!turn) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setTurn(null);
      return;
    }
    const copyOf = (pageIndex: number): Node[] => {
      const copy = copyOfPage(pageIndex);
      return copy ? [copy] : [];
    };
    const forward = turn.to > turn.from;
    const left = (s: number) => 2 * s - 1;
    const right = (s: number) => 2 * s;
    stillRef.current?.replaceChildren(
      ...copyOf(forward ? left(turn.from) : right(turn.from))
    );
    frontRef.current?.replaceChildren(
      ...copyOf(forward ? right(turn.from) : left(turn.from))
    );
    backRef.current?.replaceChildren(
      ...copyOf(forward ? left(turn.to) : right(turn.to))
    );
    const timer = window.setTimeout(() => setTurn(null), TURN_MS);
    return () => window.clearTimeout(timer);
  }, [turn, copyOfPage]);

  // ── Fitting the cover and contents ─────────────────────────────────────
  // The club's name is made smaller until its longest word fits the cover
  // and the cover isn't overfull; the contents rows until every piece fits
  // without scrolling. Measured for real, since letter counts only guess.
  useLayoutEffect(() => {
    const book = bookRef.current;
    if (!book || !size) return;
    // A page that isn't on screen has no size: show it, unseen, to measure
    const measured = (el: HTMLElement | null, fit: () => void) => {
      const page = el?.closest<HTMLElement>(".mb-page");
      if (!page) return;
      const { display, visibility } = page.style;
      if (getComputedStyle(page).display === "none") {
        page.style.display = "block";
        page.style.visibility = "hidden";
      }
      fit();
      page.style.display = display;
      page.style.visibility = visibility;
    };
    const own = ".mb-page:not(.mb-page-copy)";
    const cover = book.querySelector<HTMLElement>(`${own} .mb-cover`);
    const head = cover?.querySelector<HTMLElement>("h1") ?? null;
    const overfull = (el: HTMLElement) => el.scrollHeight > el.clientHeight + 1;
    let coverOverfull = false;
    measured(head, () => {
      if (!cover || !head) return;
      // Overfull when its last line runs into the bottom margin (which
      // scrollHeight alone doesn't notice)
      // (measured in the page's own units, so it comes out the same however
      // far the book is scaled on screen)
      const foot = cover.lastElementChild as HTMLElement | null;
      const floor =
        cover.offsetTop +
        cover.offsetHeight -
        parseFloat(getComputedStyle(cover).paddingBottom);
      const coverFull = () =>
        !!foot && foot.offsetTop + foot.offsetHeight > floor + 1;
      const fits = fitToWidth(head);
      // (With no writers left to take off, the name gives the rest)
      fitUntil(
        head,
        coverFull,
        tuned.coverLines > 0 ? fits * MASTHEAD_FLOOR : undefined
      );
      coverOverfull = coverFull();
    });
    let contentsOverfull = false;
    for (const list of book.querySelectorAll<HTMLElement>(
      `${own} .mb-contents ol`
    )) {
      measured(list, () => {
        list.classList.remove("mb-contents-tight");
        list.style.setProperty("--fit", "1");
        fitUntil(list, () => overfull(list), CONTENTS_FLOOR);
        if (!overfull(list)) return;
        if (contentsPages < pieces.length) {
          contentsOverfull = true;
          return;
        }
        // Already a page a piece (a title that long is rare): titles alone
        list.classList.add("mb-contents-tight");
        list.style.setProperty("--fit", "1");
        fitUntil(list, () => overfull(list), 0.45);
      });
    }
    // Still too much at the smallest sizes allowed: take a writer off the
    // cover, give the contents another page, and measure again
    const fewerLines = coverOverfull && tuned.coverLines > 0;
    if (fewerLines || contentsOverfull) {
      setAsked({
        key: fitKey,
        moreContents: tuned.moreContents + (contentsOverfull ? 1 : 0),
        coverLines: tuned.coverLines - (fewerLines ? 1 : 0),
      });
    }
    // After the fonts are in (the layout waits for them) and on a new size
  }, [
    size,
    layouts,
    pieces.length,
    contentsPages,
    fitKey,
    tuned.coverLines,
    tuned.moreContents,
  ]);

  // ── Commenting ─────────────────────────────────────────────────────────
  // Read shows the pages alone; Comment adds highlights, and selecting words
  // or clicking a photo starts a comment
  const [riffing, setRiffing] = useState(false);
  useEffect(() => {
    const book = bookRef.current;
    if (!book) return;
    // "Comment on this piece" at the end of a piece turns commenting on
    const onClick = (event: MouseEvent) => {
      const link = (event.target as HTMLElement).closest?.("[data-mb-comment]");
      if (!link || link.closest(".mb-page-copy")) return;
      event.preventDefault();
      setRiffing(true);
    };
    book.addEventListener("click", onClick);
    return () => book.removeEventListener("click", onClick);
  }, [size]);

  // ── Remembering the reader's place ─────────────────────────────────────
  // Kept in this browser, by page (not by number, which shifts with the
  // window's size)
  const placeKey = `riff:magazine:${issue.riffId}:place`;
  const [placeRestored, setPlaceRestored] = useState(false);
  useEffect(() => {
    if (!layouts || placeRestored) return;
    let saved: string | null = null;
    try {
      saved = window.localStorage.getItem(placeKey);
    } catch {
      // Storage can be unavailable (private windows); start at the cover
    }
    const at = saved ? pages.findIndex((p) => p.key === saved) : -1;
    if (at > 0) setSpread(Math.ceil(at / 2));
    setPlaceRestored(true);
  }, [layouts, placeRestored, pages, placeKey]);
  useEffect(() => {
    if (!placeRestored) return;
    const page = pages[2 * shown - 1] ?? pages[2 * shown];
    try {
      if (shown === 0 || !page) window.localStorage.removeItem(placeKey);
      else window.localStorage.setItem(placeKey, page.key);
    } catch {
      // Nothing to do without storage
    }
  }, [placeRestored, pages, shown, placeKey]);

  // ── The page strip ─────────────────────────────────────────────────────
  const [stripOpen, setStripOpen] = useState(false);
  const stripRef = useRef<HTMLOListElement>(null);
  useLayoutEffect(() => {
    const strip = stripRef.current;
    if (!stripOpen || !strip) return;
    for (const holder of strip.querySelectorAll<HTMLElement>("[data-spread]")) {
      const n = Number(holder.dataset.spread);
      const copies = [2 * n - 1, 2 * n]
        .map(copyOfPage)
        .filter((copy): copy is HTMLElement => !!copy);
      holder.replaceChildren(...copies);
    }
    strip
      .querySelector(".mb-thumb-on")
      ?.scrollIntoView({ block: "nearest", inline: "center" });
    // Redrawn when the pages are laid out again or comments are toggled
  }, [stripOpen, copyOfPage, layouts, riffing, spreadCount]);

  // ── Read tracking: a piece's last page, left open a moment ─────────────
  const markedRead = useRef(new Set<string>());
  useEffect(() => {
    const onScreen = [pages[2 * shown - 1], pages[2 * shown]];
    const finished = onScreen.filter(
      (p): p is Extract<Page, { kind: "text" }> =>
        p?.kind === "text" &&
        p.last &&
        p.piece.author.id !== currentUser.id &&
        !markedRead.current.has(p.piece.id)
    );
    if (finished.length === 0) return;
    const timer = window.setTimeout(() => {
      for (const page of finished) {
        markedRead.current.add(page.piece.id);
        fetch(`/api/riffs/${issue.riffId}/read`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pieceId: page.piece.id }),
        }).catch(() => {
          // Not worth interrupting the reader; the read page can mark it later
        });
      }
    }, READ_DWELL_MS);
    return () => window.clearTimeout(timer);
  }, [pages, shown, currentUser.id, issue.riffId]);

  // ── Rendering ──────────────────────────────────────────────────────────
  const folio = (pageIndex: number, label: string) => (
    <footer className="mb-folio">
      <strong>{pageIndex + 1}</strong>
      <i className="mb-folio-mark" aria-hidden="true" />
      <span>{label}</span>
    </footer>
  );

  const renderPage = (page: Page, pageIndex: number) => {
    switch (page.kind) {
      case "cover":
        return (
          <div className="mb-cover">
            <p className="mb-kicker">
              {[volume, issue.issueDate].filter(Boolean).join(" · ")}
            </p>
            <h1
              style={
                {
                  "--mb-masthead-chars": Math.max(
                    5,
                    ...masthead.split(/\s+/).map((w) => w.length)
                  ),
                } as CSSProperties
              }
            >
              {masthead}
            </h1>
            <div className="mb-cover-foot">
              <p className="mb-cover-title">{headline}</p>
              {issue.prompt && <p className="mb-deck">{issue.prompt}</p>}
              {writers.length > 0 && (
                <>
                  {/* Who wrote the issue: faces and names. (The pieces are
                      listed on the next page.) */}
                  <p className="mb-kicker mb-cover-by">Written by</p>
                  <ul>
                    {writers.slice(0, tuned.coverLines).map((writer) => (
                      <li key={writer.id}>
                        <Avatar
                          user={{
                            id: writer.id,
                            name: writer.name,
                            username: null,
                            avatarUrl: writer.avatarUrl,
                          }}
                          size={40}
                        />
                        <span>{writer.name}</span>
                      </li>
                    ))}
                    {writers.length > tuned.coverLines && (
                      <li className="mb-cover-more">
                        {tuned.coverLines > 0
                          ? `and ${writers.length - tuned.coverLines} more`
                          : `${writers.length} writers`}
                      </li>
                    )}
                  </ul>
                </>
              )}
            </div>
          </div>
        );
      case "contents":
        return (
          <div
            className={
              contentsPages > 1
                ? "mb-contents mb-contents-spread"
                : "mb-contents"
            }
          >
            {/* The second page keeps the heading's space, so the two lists
                start level */}
            <div
              className="mb-contents-head"
              aria-hidden={page.continued}
              style={page.continued ? { visibility: "hidden" } : undefined}
            >
              <p className="mb-kicker">In this issue</p>
              <h2>Contents</h2>
            </div>
            <ol>
              {page.items.map((piece, at0) => {
                const index = page.from + at0;
                const at = pages.findIndex(
                  (p) => p.kind === "opener" && p.piece.id === piece.id
                );
                return (
                  <li key={piece.id}>
                    <button
                      type="button"
                      onClick={() => openPiece(piece.id)}
                      style={
                        { "--mb-accent": accentOf(index) } as CSSProperties
                      }
                    >
                      <span className="mb-contents-number">
                        <span>{at >= 0 ? at + 1 : twoDigits(index + 1)}</span>
                      </span>
                      <span className="mb-contents-text">
                        <strong>{piece.title || "Untitled"}</strong>
                        {piece.subtitle && <em>{piece.subtitle}</em>}
                        <span>
                          {piece.author.name}
                          <span className="mb-dot">·</span>
                          {piece.readLengthMin} min
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
            {folio(pageIndex, masthead)}
          </div>
        );
      case "prompt":
        return (
          <div className="mb-prompt">
            <p className="mb-kicker">The prompt</p>
            <h2>{headline}</h2>
            {issue.prompt && <p className="mb-prompt-text">{issue.prompt}</p>}
            <p className="mb-prompt-note">
              {pieces.length === 1 ? "1 piece" : `${pieces.length} pieces`}
              <span className="mb-dot">·</span>
              {pieces.reduce((sum, p) => sum + p.readLengthMin, 0)} minutes
            </p>
            {folio(
              pageIndex,
              [volume, issue.issueDate].filter(Boolean).join(" · ")
            )}
          </div>
        );
      case "filler":
        return (
          <div className="mb-filler">
            {page.quote ? (
              <>
                <p className="mb-filler-quote">{page.quote.text}</p>
                <p className="mb-kicker">
                  {page.quote.piece.author.name}
                  <span className="mb-dot">·</span>
                  {page.quote.piece.title || "Untitled"}
                </p>
              </>
            ) : (
              <>
                <p className="mb-kicker">Next</p>
                <p className="mb-filler-next">
                  {page.next.title || "Untitled"}
                </p>
                <p className="mb-kicker">{page.next.author.name}</p>
              </>
            )}
          </div>
        );
      case "opener":
        return page.piece.coverImage ? (
          <div className="mb-opener-photo">
            <Image
              src={page.piece.coverImage}
              alt=""
              fill
              sizes="50vw"
              style={{ objectFit: "cover" }}
            />
          </div>
        ) : (
          <div className="mb-opener-type">
            <p className="mb-kicker">No. {twoDigits(page.index + 1)}</p>
            <h2>
              <Title text={page.piece.title || "Untitled"} />
            </h2>
            {page.piece.subtitle && (
              <p className="mb-deck">{page.piece.subtitle}</p>
            )}
            <Byline piece={page.piece} />
          </div>
        );
      case "text":
        // A photo with the page to itself
        if (page.text.plate) {
          return <Blocks nodes={[page.text.plate]} className="mb-plate-page" />;
        }
        return (
          <div
            className={
              // A page holding only a photo or video sets it mid-page
              !(page.first && page.piece.coverImage) &&
              page.text.sections.length === 1 &&
              page.text.sections[0].spanner &&
              !page.text.sections[0].columns[0].length &&
              !page.text.sections[0].columns[1].length
                ? "mb-text mb-text-lone"
                : "mb-text"
            }
            style={
              {
                "--mb-col-h": `${formats[page.piece.id]?.columnHeight ?? columnHeight}px`,
                "--mb-wide-line": `${formats[page.piece.id]?.line ?? WIDE_LINE_HEIGHT}px`,
                "--mb-type": formats[page.piece.id]?.type ?? 1,
              } as CSSProperties
            }
          >
            {page.first && page.piece.coverImage && (
              <div
                className="mb-head"
                style={
                  {
                    "--mb-head-h": `${headHeights[page.piece.id] ?? 0}px`,
                  } as CSSProperties
                }
              >
                <Headline piece={page.piece} index={page.index} />
              </div>
            )}
            {page.text.sections.map((section, n) => (
              <Fragment key={section.key}>
                {section.spanner && (
                  <Blocks
                    nodes={[section.spanner]}
                    className={n > 0 ? "mb-span mb-span-mid" : "mb-span"}
                  />
                )}
                <div className="mb-columns" style={{ height: section.height }}>
                  {section.aside ? (
                    // A photo or player at the side, the text beside it
                    <>
                      <Blocks
                        nodes={section.columns[0]}
                        className="mb-col mb-col-wide"
                        style={{ width: section.aside.textWidth }}
                      />
                      <Blocks
                        nodes={[section.aside.block]}
                        className={
                          // A player sits on the left, a photo on the right
                          section.aside.block.classList.contains(
                            "spotify-embed-wrapper"
                          )
                            ? "mb-aside mb-aside-left"
                            : "mb-aside"
                        }
                        style={{ width: section.aside.width }}
                      />
                    </>
                  ) : formats[page.piece.id]?.columns === 1 ? (
                    <Blocks
                      nodes={section.columns[0]}
                      className="mb-col mb-col-wide"
                    />
                  ) : (
                    <>
                      <Blocks nodes={section.columns[0]} className="mb-col" />
                      <Blocks nodes={section.columns[1]} className="mb-col" />
                    </>
                  )}
                </div>
              </Fragment>
            ))}
            {folio(
              pageIndex,
              `${page.piece.title || "Untitled"} · ${page.piece.author.name}`
            )}
          </div>
        );
      case "colophon":
        return (
          <div className="mb-colophon">
            <p className="mb-kicker">
              {[masthead, volume].filter(Boolean).join(" · ")}
            </p>
            {pieces.length > 0 && (
              <p className="mb-colophon-names">
                Written by{" "}
                {[...new Set(pieces.map((p) => p.author.name))].join(", ")}
              </p>
            )}
            <Link href={`/riffs/${issue.riffId}`}>Back to the riff</Link>
          </div>
        );
    }
  };

  const accentFor = (page: Page): string =>
    page.kind === "opener" || page.kind === "text" || page.kind === "filler"
      ? accentOf(page.index)
      : accentOf(issue.volumeNumber ?? 0);

  const forward = turn ? turn.to > turn.from : true;
  const rootStyle = size
    ? ({
        "--mb-pw": `${size.width}px`,
        "--mb-ph": `${size.height}px`,
        "--mb-col-w": `${columnWidth}px`,
        "--mb-col-h": `${columnHeight}px`,
      } as CSSProperties)
    : undefined;

  return (
    <div ref={rootRef} className="mb-root" style={rootStyle}>
      <nav className="mb-bar" aria-label="Magazine">
        <Link href={`/riffs/${issue.riffId}`}>Close</Link>
        <span className="mb-bar-title">
          {masthead}
          {volume && <span> · {volume}</span>}
        </span>
        <div className="mb-bar-tools">
          <button type="button" onClick={() => turnTo(1)}>
            Contents
          </button>
          <button
            type="button"
            aria-expanded={stripOpen}
            onClick={() => setStripOpen((open) => !open)}
          >
            Pages
          </button>
          <div className="mb-mode" role="group" aria-label="Mode">
            <button
              type="button"
              aria-pressed={!riffing}
              onClick={() => setRiffing(false)}
            >
              Read
            </button>
            <button
              type="button"
              aria-pressed={riffing}
              onClick={() => setRiffing(true)}
            >
              Comment
            </button>
          </div>
        </div>
      </nav>

      {size && (
        <div
          className="mb-stage"
          style={
            {
              // A page on its own sits in the middle of the screen like a
              // closed magazine: the cover (a right-hand page) moves half a
              // page left, a lone last page half a page right
              "--mb-shift": `${
                (shown === 0 ? -0.5 : pages[2 * shown] ? 0 : 0.5) *
                size.width *
                scale
              }px`,
            } as CSSProperties
          }
        >
          {shown > 0 && (
            <button
              type="button"
              className="mb-arrow mb-arrow-prev"
              aria-label="Previous pages"
              onClick={() => turnTo(shown - 1)}
            >
              <span aria-hidden="true">←</span>
            </button>
          )}

          {/* The book at its one size, shrunk to fit; this box is the room it
              takes up on screen */}
          <div
            className="mb-fit"
            style={{
              width: size.width * 2 * scale,
              height: size.height * scale,
            }}
          >
            <div
              ref={bookRef}
              style={{ transform: `scale(${scale})` }}
              className={[
                "mb-book",
                turn
                  ? forward
                    ? "mb-turning-forward"
                    : "mb-turning-back"
                  : "",
              ].join(" ")}
            >
              {pages.map((page, pageIndex) => {
                const isLeft = pageIndex % 2 === 1;
                const on =
                  pageIndex === 2 * shown - 1 || pageIndex === 2 * shown;
                return (
                  <div
                    key={page.key}
                    ref={(el) => {
                      pageRefs.current[pageIndex] = el;
                    }}
                    className={[
                      "mb-page",
                      isLeft ? "mb-left" : "mb-right",
                      on ? "mb-on" : "",
                    ].join(" ")}
                    style={{ "--mb-accent": accentFor(page) } as CSSProperties}
                    data-piece-id={
                      page.kind === "text" ? page.piece.id : undefined
                    }
                    // How the piece was read (classify.ts), for checking a
                    // real issue in the browser's inspector
                    data-piece-kind={
                      page.kind === "text" ? kindOf(page.piece.id) : undefined
                    }
                    data-piece-kind-why={
                      page.kind === "text"
                        ? `${guesses[page.piece.id]?.sure ? "sure" : "unsure"}: ${guesses[page.piece.id]?.why ?? ""}`
                        : undefined
                    }
                    aria-hidden={!on}
                  >
                    {renderPage(page, pageIndex)}
                  </div>
                );
              })}

              {turn && (
                <div
                  key={turn.id}
                  className={`mb-turn ${forward ? "mb-turn-forward" : "mb-turn-back"}`}
                  aria-hidden="true"
                >
                  <div ref={stillRef} className="mb-turn-still" />
                  <div className="mb-leaf">
                    <div
                      ref={frontRef}
                      className="mb-leaf-face mb-leaf-front"
                    />
                    <div ref={backRef} className="mb-leaf-face mb-leaf-back" />
                  </div>
                </div>
              )}
            </div>
          </div>

          {shown < spreadCount - 1 && (
            <button
              type="button"
              className="mb-arrow mb-arrow-next"
              aria-label="Next pages"
              onClick={() => turnTo(shown + 1)}
            >
              <span aria-hidden="true">→</span>
            </button>
          )}
        </div>
      )}

      {/* Every spread in miniature, to jump around the issue */}
      {stripOpen && size && (
        <div className="mb-strip" aria-label="All pages">
          <ol
            ref={stripRef}
            style={
              { "--mb-thumb": THUMB_HEIGHT / size.height } as CSSProperties
            }
          >
            {Array.from({ length: spreadCount }, (_, n) => (
              <li key={n}>
                <button
                  type="button"
                  className={n === shown ? "mb-thumb mb-thumb-on" : "mb-thumb"}
                  aria-label={
                    n === 0 ? "Cover" : `Pages ${2 * n} and ${2 * n + 1}`
                  }
                  aria-current={n === shown ? "true" : undefined}
                  onClick={() => {
                    turnTo(n);
                    setStripOpen(false);
                  }}
                >
                  <span className="mb-thumb-pages" data-spread={n} />
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}

      {/* Commenting: one engine per piece (the same one the read page uses),
          drawing its highlights on that piece's pages. Its pop-ups show here. */}
      {layouts &&
        pieces.map((piece) => (
          <PieceReader
            key={piece.id}
            piece={{ id: piece.id, currentContent: piece.content }}
            riffId={issue.riffId}
            clubId={issue.clubId}
            currentUser={currentUser}
            initialComments={piece.comments}
            quoteContext={
              currentUser.id === piece.author.id
                ? {
                    pieceId: piece.id,
                    pieceTitle: piece.title,
                    authorName: piece.author.name,
                    authorAvatarUrl: piece.author.avatarUrl,
                    authorId: piece.author.id,
                    coverImage: piece.coverImage,
                    clubName: issue.clubName,
                    volumeNumber: issue.volumeNumber,
                    isPublic: Boolean(piece.isPublic),
                    isAuthor: true,
                  }
                : undefined
            }
            isRiffMode={riffing}
            popups
            style={{ display: "none" }}
            renderWriting={(surface) => (
              <BookComments
                {...surface}
                pieceId={piece.id}
                root={bookRef}
                layoutKey={layouts}
              />
            )}
          />
        ))}

      {/* Unseen: the editors that render each piece, and the columns the
          page-maker measures in */}
      <div className="mb-sources" aria-hidden="true">
        {pieces.map((piece) => (
          <PieceSource key={piece.id} piece={piece} onReady={handleSource} />
        ))}
      </div>
      <div className="mb-measure" aria-hidden="true">
        <div ref={columnMeasurer} className="mb-col" />
        <div ref={spanMeasurer} className="mb-span" />
        {pieces.map((piece, index) => (
          <div
            key={piece.id}
            ref={(el) => {
              headlineMeasurers.current[piece.id] = el;
            }}
            className="mb-measure-headline"
          >
            <Headline piece={piece} index={index} />
          </div>
        ))}
      </div>
    </div>
  );
}
