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
  type MouseEvent,
  type WheelEvent,
} from "react";
import {
  KINDS,
  classify,
  type PieceKind,
} from "@/components/magazine/book/classify";
import {
  loadImageSizes,
  type ImageSizes,
} from "@/components/magazine/book/imageSizes";
import {
  layOutPiece,
  type LaidPiece,
} from "@/components/magazine/book/layOutPiece";
import {
  ACCENTS,
  Blocks,
  Byline,
  Headline,
  PieceSource,
  Title,
  pullQuoteOf,
  type PrintedPiece,
} from "@/components/magazine/book/parts";
import type { TextPage } from "@/components/magazine/book/paginate";
import { fitUntil } from "@/components/magazine/fitText";
import { FullPhoto } from "./FullPhoto";
import ZineCover, {
  ZineBack,
  fitCover,
  useFontsLoaded,
  writerNames,
} from "./ZineCover";
import { buildPages, type ZinePage } from "./buildPages";
import { gridPhotos, insideColor, styleOf, takesPhotos } from "./covers";
import { isLandscape, photosIn, prepareSource } from "./prepareSource";
import {
  BLEED,
  COLUMN_GAP,
  COLUMN_WIDTH,
  MARGIN,
  PPI,
  SHEET,
  SOFT_BELOW,
  TEXT,
  TEXT_HEIGHT,
  TRIM,
} from "./sheet";
import type { CoverWords, Opener, PieceChoice, Selection, Zine } from "./types";

const NO_CHOICE: PieceChoice = {};
// Room around the open zine, for the arrows and the line under it
const STAGE_MARGIN_X = 88;
const STAGE_MARGIN_Y = 56;
const MIN_SCALE = 0.2;
const MAX_SCALE = 1;
// How long a page takes to turn; matches mb-turn in book.css
const TURN_MS = 800;
const WHEEL_COOLDOWN_MS = 900;
const WHEEL_THRESHOLD = 24;

export interface SoftPhoto {
  src: string;
  // The piece it's in; null on the cover
  pieceId: string | null;
  page: number;
  ppi: number;
}

/** What the controls and the export need to know about the pages. */
export interface ZineFacts {
  pageCount: number;
  soft: SoftPhoto[];
  // Photos that never loaded, by address
  missing: string[];
  // Each piece's photos, in order, and how the page-maker reads it
  photos: Record<string, string[]>;
  kinds: Record<string, PieceKind>;
  openers: Record<string, Opener>;
  bannerSize: { width: number; height: number } | null;
  // The opening note is too long for its page, even in small type
  noteCut: boolean;
}

/** Whether nothing was put on a page, except the mark a piece ends with. */
const isBarePage = (page: TextPage | undefined) =>
  !!page &&
  !page.plate &&
  page.sections.every(
    ({ spanner, aside, columns }) =>
      !spanner &&
      !aside &&
      columns
        .flat()
        .every(
          (block) =>
            !block.textContent?.trim() &&
            !block.matches("img") &&
            !block.querySelector("img")
        )
  );

/** Whether a page set from the bottom up has type running off its top. */
function runsOffTop(page: HTMLElement): boolean {
  const first = page.firstElementChild;
  if (!first || !page.offsetHeight) return false;
  const box = page.getBoundingClientRect();
  // (the pages are scaled to fit the window)
  const above =
    (first.getBoundingClientRect().top - box.top) *
    (page.offsetHeight / box.height);
  const room = first.matches(".zn-banner")
    ? 0
    : parseFloat(getComputedStyle(page).paddingTop);
  return above < room - 1;
}

/**
 * How a piece opens. Left alone, a wide cover photo (most of Riff's are) goes
 * above the title: filling a tall page would crop half of it away and print
 * what's left at half the sharpness. A tall one gets the whole page.
 */
function openerFor(
  piece: PrintedPiece,
  choice: PieceChoice | undefined,
  imageSizes: ImageSizes | null
): Opener {
  if (!piece.coverImage) return choice?.opener === "none" ? "none" : "color";
  return (
    choice?.opener ??
    (isLandscape(imageSizes?.get(piece.coverImage)) ? "banner" : "photo")
  );
}
const spreadOfPage = (at: number) => Math.ceil(at / 2);
const isOfPiece = (page: ZinePage | undefined) =>
  page?.kind === "opener" || page?.kind === "text";
// Whether the title is on the opening page, not above the text
const titleOnOpener = (opener: Opener) =>
  opener === "color" || opener === "banner";

export default function ZinePages({
  pieces,
  zine,
  coverPhoto,
  banner,
  selection,
  onSelect,
  onFacts,
}: {
  pieces: PrintedPiece[];
  zine: Zine;
  // Address of the cover's photo, if it has one
  coverPhoto: string | null;
  // The club's banner image, if there is one
  banner: string | null;
  selection: Selection;
  onSelect: (selection: Selection) => void;
  onFacts: (facts: ZineFacts) => void;
}) {
  const { cover } = zine;
  const text = TEXT[zine.textSize];
  const accentOf = useCallback(
    (piece: PrintedPiece, index: number) =>
      ACCENTS[(zine.pieces[piece.id]?.accent ?? index) % ACCENTS.length],
    [zine.pieces]
  );
  // ── Sources: each piece's rendered writing, photo sizes, fonts ─────────
  const [sources, setSources] = useState<Record<string, HTMLElement>>({});
  const handleSource = useCallback((pieceId: string, content: HTMLElement) => {
    setSources((prev) =>
      prev[pieceId] === content ? prev : { ...prev, [pieceId]: content }
    );
  }, []);
  const sourcesReady = pieces.every((p) => sources[p.id]);

  // Every photo's address, so that only a new photo is waited for
  const photos = useMemo(() => {
    const found: Record<string, string[]> = {};
    if (!sourcesReady) return found;
    for (const piece of pieces) found[piece.id] = photosIn(sources[piece.id]);
    return found;
  }, [pieces, sources, sourcesReady]);
  const [imageSizes, setImageSizes] = useState<ImageSizes | null>(null);
  useEffect(() => {
    if (!sourcesReady) return;
    let cancelled = false;
    loadImageSizes(
      pieces.map((piece) => sources[piece.id]),
      [...pieces.map((piece) => piece.coverImage), coverPhoto, banner].filter(
        (src): src is string => !!src
      )
    ).then((sizes) => {
      if (!cancelled) setImageSizes(sizes);
    });
    return () => {
      cancelled = true;
    };
  }, [sourcesReady, pieces, sources, coverPhoto, banner]);

  // ── Layout: deal every piece onto pages ────────────────────────────────
  const column = useRef<HTMLDivElement>(null);
  const span = useRef<HTMLDivElement>(null);
  const headlines = useRef<Record<string, HTMLDivElement | null>>({});
  const [laid, setLaid] = useState<Record<string, LaidPiece> | null>(null);
  const [kinds, setKinds] = useState<Record<string, PieceKind>>({});
  // Pages are measured, so they wait until there's room to show them: in a
  // window too small for a zine, everything here measures nothing
  const [onScreen, setOnScreen] = useState(false);
  // A piece is only laid out again when something it depends on changed
  const cache = useRef(new Map<string, { of: unknown[]; laid: LaidPiece }>());

  useLayoutEffect(() => {
    const columnEl = column.current;
    const spanEl = span.current;
    if (!onScreen || !sourcesReady || !imageSizes || !columnEl || !spanEl) {
      return;
    }
    const next: Record<string, LaidPiece> = {};
    const read: Record<string, PieceKind> = {};
    for (const piece of pieces) {
      const choice = zine.pieces[piece.id] ?? NO_CHOICE;
      const opener = openerFor(piece, choice, imageSizes);
      const headline = titleOnOpener(opener)
        ? null
        : (headlines.current[piece.id]?.offsetHeight ?? 0);
      const source = sources[piece.id];
      const of = [
        source,
        imageSizes,
        choice.photos,
        choice.kind,
        opener,
        headline,
        zine.textSize,
      ];
      const ready = prepareSource({
        source,
        photos: choice.photos ?? {},
        imageSizes,
        openerPhoto:
          opener === "photo" || opener === "banner" ? piece.coverImage : null,
      });
      // Read without its videos and songs, which would have it set as a
      // piece about them
      const guess = classify(ready);
      read[piece.id] = guess.kind;
      const before = cache.current.get(piece.id);
      if (before && before.of.every((value, n) => value === of[n])) {
        next[piece.id] = before.laid;
        continue;
      }
      next[piece.id] = layOutPiece({
        source: ready,
        format:
          choice.kind && choice.kind !== guess.kind
            ? KINDS[choice.kind].format
            : guess.format,
        column: columnEl,
        span: spanEl,
        textHeight: TEXT_HEIGHT,
        line: text.line,
        wideLine: text.wideLine,
        headline,
        imageSizes,
      });
      // Nothing but a video or a song: no text page, unless it carries the
      // title
      if (!ready.textContent?.trim() && !ready.querySelector("img")) {
        next[piece.id].pages = headline === null ? [] : [{ sections: [] }];
      }
      // Nor before photos that all have pages of their own
      if (headline === null && isBarePage(next[piece.id].pages[0])) {
        next[piece.id].pages = next[piece.id].pages.slice(1);
      }
      cache.current.set(piece.id, { of, laid: next[piece.id] });
    }
    setKinds(read);
    setLaid(next);
  }, [
    onScreen,
    pieces,
    sources,
    sourcesReady,
    imageSizes,
    zine.pieces,
    zine.textSize,
    text,
  ]);

  const openerOf = useCallback(
    (piece: PrintedPiece) =>
      openerFor(piece, zine.pieces[piece.id], imageSizes),
    [zine.pieces, imageSizes]
  );
  const pages = useMemo(() => {
    if (!laid || !pieces.every((p) => laid[p.id])) return null;
    return buildPages({
      pieces,
      layouts: Object.fromEntries(pieces.map((p) => [p.id, laid[p.id].pages])),
      openerOf,
      quoteOf: (piece) => pullQuoteOf(piece.content),
      hasNote: !!zine.note.trim(),
    });
  }, [laid, pieces, openerOf, zine.note]);

  // ── The cover's template and photos ────────────────────────────────────
  const coverPhotos = useMemo(
    () =>
      takesPhotos(cover.style)
        ? gridPhotos(cover, cover.style, pieces, photos, banner)
        : [],
    [cover, pieces, photos, banner]
  );
  const coverStyle = styleOf(cover, {
    photo: !!coverPhoto,
    photos: coverPhotos.length,
    banner: !!banner,
  });

  const coverAccent = insideColor(cover, coverStyle);
  const bannerSize = (banner && imageSizes?.get(banner)) || null;

  // ── Fitting what has a page of its own ─────────────────────────────────
  const rootRef = useRef<HTMLDivElement>(null);
  const fontsLoaded = useFontsLoaded();
  const [noteCut, setNoteCut] = useState(false);
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || !pages) return;
    const face = root.querySelector<HTMLElement>(".zn-cover");
    if (face) fitCover(face);
    for (const list of root.querySelectorAll<HTMLElement>(".mb-contents ol")) {
      list.style.setProperty("--fit", "1");
      fitUntil(list, () => list.scrollHeight > list.clientHeight + 1, 0.45);
    }
    for (const page of root.querySelectorAll<HTMLElement>(
      ".mb-opener-type, .mb-filler"
    )) {
      const title = page.querySelector<HTMLElement>("h2, .mb-filler-next");
      title?.style.setProperty("--fit", "1");
      if (title) fitUntil(title, () => runsOffTop(page), 0.25);
    }
    const note = root.querySelector<HTMLElement>(".zn-note");
    const isCut = () => !!note && note.scrollHeight > note.clientHeight + 1;
    note?.style.setProperty("--fit", "1");
    if (note) fitUntil(note, isCut, 0.6);
    setNoteCut(isCut());
    // (zine.cover: any change to it can change what fits)
  }, [
    pages,
    zine.cover,
    zine.note,
    pieces,
    coverStyle,
    coverPhoto,
    fontsLoaded,
  ]);

  // ── What the controls need to know ─────────────────────────────────────
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || !pages || !imageSizes) return;
    // The lowest resolution each photo is printed at, in pixels per inch
    const lowest = new Map<string, SoftPhoto>();
    for (const img of root.querySelectorAll<HTMLImageElement>(".zn-page img")) {
      const src = img.dataset.photo ?? img.getAttribute("src") ?? "";
      const size = imageSizes.get(src);
      const page = img.closest<HTMLElement>(".zn-page");
      if (!size || !page || !img.offsetWidth) continue;
      const across = img.offsetWidth / size.width;
      const down = img.offsetHeight / size.height;
      const stretch =
        getComputedStyle(img).objectFit === "contain"
          ? Math.min(across, down)
          : Math.max(across, down);
      const ppi = Math.round(PPI / stretch);
      const pieceId = page.dataset.pieceId ?? null;
      const key = `${pieceId}:${src}`;
      if (ppi < SOFT_BELOW && ppi < (lowest.get(key)?.ppi ?? Infinity)) {
        lowest.set(key, { src, pieceId, page: Number(page.dataset.page), ppi });
      }
    }
    const wanted = [
      ...pieces.flatMap((p) => [p.coverImage, ...(photos[p.id] ?? [])]),
      coverPhoto,
      ...(coverStyle === "banner" ? [banner] : []),
    ].filter((src): src is string => !!src);
    onFacts({
      pageCount: pages.length,
      soft: [...lowest.values()].sort((a, b) => a.page - b.page),
      missing: [...new Set(wanted)].filter((src) => !imageSizes.has(src)),
      photos,
      kinds,
      openers: Object.fromEntries(pieces.map((p) => [p.id, openerOf(p)])),
      bannerSize,
      noteCut,
    });
  }, [
    pages,
    pieces,
    photos,
    kinds,
    openerOf,
    imageSizes,
    coverPhoto,
    banner,
    bannerSize,
    noteCut,
    coverStyle,
    cover,
    onFacts,
  ]);

  // ── Room on screen ─────────────────────────────────────────────────────
  const [scale, setScale] = useState(0.5);
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const observer = new ResizeObserver(([{ contentRect: room }]) => {
      setOnScreen(room.width > 0);
      setScale(
        Math.max(
          MIN_SCALE,
          Math.min(
            MAX_SCALE,
            (room.width - STAGE_MARGIN_X * 2) / (TRIM.width * 2),
            (room.height - STAGE_MARGIN_Y * 2) / TRIM.height
          )
        )
      );
    });
    observer.observe(root);
    return () => observer.disconnect();
  }, []);

  // ── Turning pages ──────────────────────────────────────────────────────
  // The zine lies closed on its front cover, opens two pages at a time, and
  // closes on its back cover. Spread n holds pages 2n - 1 (left) and 2n
  // (right), so the first and last have one page.
  const lastSpread = pages ? pages.length / 2 : 0;
  // Remembered by page, since a change can move every page after it
  const [place, setPlace] = useState({ key: "cover", spread: 0 });
  const placeAt = pages?.findIndex((page) => page.key === place.key) ?? 0;
  const shown =
    placeAt >= 0 ? spreadOfPage(placeAt) : Math.min(place.spread, lastSpread);
  const [turn, setTurn] = useState<{
    from: number;
    to: number;
    id: number;
  } | null>(null);
  const turnCount = useRef(0);
  const turnTo = useCallback(
    (target: number) => {
      const to = Math.max(0, Math.min(lastSpread, target));
      const first = pages?.[Math.max(0, 2 * to - 1)];
      if (!first || to === shown) return;
      turnCount.current += 1;
      setTurn({ from: shown, to, id: turnCount.current });
      setPlace({ key: first.key, spread: to });
    },
    [pages, shown, lastSpread]
  );

  // Turning a page brings up the controls for what's on the new ones
  const pieceId =
    selection.kind === "piece" || selection.kind === "photo"
      ? selection.pieceId
      : null;
  const flipTo = useCallback(
    (target: number) => {
      const to = Math.max(0, Math.min(lastSpread, target));
      if (!pages || to === shown) return;
      turnTo(to);
      if (to === 0) return onSelect({ kind: "cover" });
      if (to === lastSpread) return onSelect({ kind: "back" });
      const here = [pages[2 * to - 1], pages[2 * to]].filter(isOfPiece);
      const page =
        here.find((p) => p.piece.id === pieceId) ??
        here.find((p) => p.kind === "opener" || p.first) ??
        here[0];
      onSelect(
        page ? { kind: "piece", pieceId: page.piece.id } : { kind: "zine" }
      );
    },
    [pages, shown, lastSpread, turnTo, onSelect, pieceId]
  );

  // Choosing something in the controls turns to it, and a photo is followed
  // to wherever it was sent
  const photo = selection.kind === "photo" ? selection.src : null;
  const { kind } = selection;
  useEffect(() => {
    if (!pages) return;
    const isOn = (at: number) => at >= 0 && spreadOfPage(at) === shown;
    if (kind === "zine") {
      // The whole zine is worked on from its contents, not from a cover
      if (shown === 0 || shown === lastSpread) turnTo(1);
      return;
    }
    if (kind === "cover" || kind === "back" || kind === "note") {
      const at = pages.findIndex((page) => page.kind === kind);
      if (at >= 0) turnTo(spreadOfPage(at));
      return;
    }
    const holding = photo
      ? [
          ...(rootRef.current?.querySelectorAll<HTMLElement>(
            `.zn-spread .zn-page[data-piece-id="${CSS.escape(pieceId ?? "")}"]:has(img[src="${CSS.escape(photo)}"])`
          ) ?? []),
        ].map((el) => Number(el.dataset.page) - 1)
      : [];
    const ofPiece = pages.flatMap((page, at) =>
      isOfPiece(page) && page.piece.id === pieceId ? [at] : []
    );
    const wanted = holding.length ? holding : ofPiece;
    if (wanted.length && !wanted.some(isOn)) turnTo(spreadOfPage(wanted[0]));
    // Only when what's chosen, or a chosen photo's pages, changed: turning
    // pages by hand must not be undone
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, pieceId, photo, photo ? pages : !!pages]);

  // Arrow keys, and a swipe or wheel over the zine
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        event.defaultPrevented ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        target?.closest("input, textarea, [role='dialog']")
      ) {
        return;
      }
      const by = { ArrowRight: 1, PageDown: 1, ArrowLeft: -1, PageUp: -1 }[
        event.key
      ];
      if (!by) return;
      event.preventDefault();
      flipTo(shown + by);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shown, flipTo]);
  const lastWheel = useRef(0);
  const onWheel = (event: WheelEvent) => {
    const amount =
      Math.abs(event.deltaX) > Math.abs(event.deltaY)
        ? event.deltaX
        : event.deltaY;
    const now = Date.now();
    if (
      Math.abs(amount) < WHEEL_THRESHOLD ||
      now - lastWheel.current < WHEEL_COOLDOWN_MS
    ) {
      return;
    }
    lastWheel.current = now;
    flipTo(shown + (amount > 0 ? 1 : -1));
  };

  // The turn itself, as in MagazineBook: the new spread is already in place.
  // Over it, still copies: the page being turned (the old page on its front,
  // the new one on its back) and the old page on the far side.
  const bookRef = useRef<HTMLDivElement>(null);
  const stillRef = useRef<HTMLDivElement>(null);
  const frontRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!turn) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setTurn(null);
      return;
    }
    const copyOf = (at: number): Node[] => {
      const slot = bookRef.current?.querySelector(
        `.zn-spread > .zn-slot[data-at="${at}"]`
      );
      if (!slot) return [];
      const copy = slot.cloneNode(true) as HTMLElement;
      copy.querySelectorAll("[id]").forEach((el) => el.removeAttribute("id"));
      copy.querySelector(".zn-page")?.classList.add("mb-page-copy");
      return [copy];
    };
    const forward = turn.to > turn.from;
    const left = (spread: number) => 2 * spread - 1;
    const right = (spread: number) => 2 * spread;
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
  }, [turn]);

  // Clicking something on the cover brings up the controls for just that
  const selectOnCover = (event: MouseEvent) => {
    const words = (event.target as HTMLElement).closest<HTMLElement>(
      "[data-words]"
    );
    if (words) {
      return onSelect({
        kind: "cover",
        tab: "words",
        words: words.dataset.words as CoverWords,
      });
    }
    // (a photo can be under the words' box)
    const src = document
      .elementsFromPoint(event.clientX, event.clientY)
      .map((el) => (el as HTMLElement).dataset.photo)
      .find(Boolean);
    if (coverStyle === "banner" && src)
      return onSelect({ kind: "cover", tab: "design" });
    onSelect(
      src
        ? { kind: "cover", tab: "photos", src }
        : { kind: "cover", tab: "colors" }
    );
  };

  const select = (event: MouseEvent, page: ZinePage) => {
    event.preventDefault();
    if (page.kind === "cover") return selectOnCover(event);
    if (page.kind === "back" || page.kind === "note") {
      return onSelect({ kind: page.kind });
    }
    if (page.kind === "opener") {
      return onSelect({ kind: "piece", pieceId: page.piece.id });
    }
    if (page.kind === "text") {
      const pieceId = page.piece.id;
      const target = (event.target as HTMLElement).closest(
        "img, figure, .zn-group > div"
      );
      const photo = target?.matches("img")
        ? target
        : target?.querySelector("img");
      const src = photo?.getAttribute("src");
      if (src && photos[pieceId]?.includes(src)) {
        return onSelect({ kind: "photo", pieceId, src });
      }
      return onSelect({ kind: "piece", pieceId });
    }
    onSelect({ kind: "zine" });
  };

  // ── Rendering ──────────────────────────────────────────────────────────
  const folio = (pageIndex: number, label: string) => (
    <footer className="mb-folio">
      <strong>{pageIndex + 1}</strong>
      <i className="mb-folio-mark" aria-hidden="true" />
      <span>{label}</span>
    </footer>
  );
  const names = writerNames(pieces);

  const renderPage = (page: ZinePage, pageIndex: number) => {
    switch (page.kind) {
      case "cover":
        return (
          <ZineCover
            cover={cover}
            style={coverStyle}
            photo={coverPhoto}
            photos={coverPhotos}
            banner={banner}
            pieces={pieces}
            names={names}
            bannerSize={bannerSize}
          />
        );
      case "credits":
        return (
          <div className="mb-colophon zn-credits">
            <p className="mb-kicker">
              {[cover.issue, cover.date].filter(Boolean).join(" · ")}
            </p>
            <p className="mb-colophon-names">Written by {names}</p>
            <p className="mb-kicker">Made with Riff</p>
          </div>
        );
      case "note":
        return (
          <div className="mb-prompt">
            <h2>{cover.title || cover.name}</h2>
            <p className="mb-prompt-text zn-note">{zine.note}</p>
            {folio(pageIndex, cover.name)}
          </div>
        );
      case "contents":
        return (
          <div className="mb-contents">
            <div className="mb-contents-head">
              <p className="mb-kicker">In this issue</p>
              <h2>Contents</h2>
            </div>
            <ol>
              {page.items.map((piece, n) => {
                const index = page.from + n;
                const at =
                  pages?.findIndex(
                    (p) =>
                      (p.kind === "opener" || p.kind === "text") &&
                      p.piece.id === piece.id
                  ) ?? 0;
                return (
                  <li key={piece.id}>
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        onSelect({ kind: "piece", pieceId: piece.id });
                      }}
                      style={
                        {
                          "--mb-accent": accentOf(piece, index),
                        } as CSSProperties
                      }
                    >
                      <span className="mb-contents-number">
                        <span>{at + 1}</span>
                      </span>
                      <span className="mb-contents-text">
                        <strong>{piece.title || "Untitled"}</strong>
                        {piece.subtitle && <em>{piece.subtitle}</em>}
                        <span>{piece.author.name}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
            {folio(pageIndex, cover.name)}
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
              page.next && (
                <>
                  <p className="mb-kicker">Next</p>
                  <p className="mb-filler-next">
                    {page.next.title || "Untitled"}
                  </p>
                  <p className="mb-kicker">{page.next.author.name}</p>
                </>
              )
            )}
          </div>
        );
      case "opener": {
        const { piece } = page;
        const opener = openerOf(piece);
        const photo = piece.coverImage && opener !== "color" && (
          <FullPhoto
            src={piece.coverImage}
            focus={zine.pieces[piece.id]?.photos?.[piece.coverImage]?.focus}
          />
        );
        if (photo && opener === "photo") {
          return <div className="mb-opener-photo">{photo}</div>;
        }
        const size = piece.coverImage && imageSizes?.get(piece.coverImage);
        return (
          <div className="mb-opener-type">
            {photo && (
              <div
                className="zn-banner"
                style={{
                  aspectRatio: size
                    ? `${size.width} / ${size.height}`
                    : "3 / 2",
                }}
              >
                {photo}
              </div>
            )}
            <h2>
              <Title text={piece.title || "Untitled"} />
            </h2>
            {piece.subtitle && <p className="mb-deck">{piece.subtitle}</p>}
            <Byline piece={piece} readTime={false} />
          </div>
        );
      }
      case "text": {
        if (page.text.plate) {
          return <Blocks nodes={[page.text.plate]} className="mb-plate-page" />;
        }
        const setting = laid?.[page.piece.id].setting;
        const wide = setting?.columns === 1;
        const { sections } = page.text;
        const headed = page.first && !titleOnOpener(openerOf(page.piece));
        // A page holding only a photo sets it mid-page
        const lone =
          !headed &&
          sections.length === 1 &&
          (sections[0].spanner || sections[0].aside) &&
          !sections[0].columns[0].length &&
          !sections[0].columns[1].length;
        return (
          <div
            className={[
              "mb-text",
              lone ? "mb-text-lone" : "",
              lone && sections[0].aside ? "zn-lone-aside" : "",
            ].join(" ")}
            style={
              {
                "--mb-col-h": `${setting?.columnHeight ?? TEXT_HEIGHT}px`,
                "--mb-wide-line": `${setting?.line ?? text.wideLine}px`,
                "--mb-type": setting?.type ?? 1,
              } as CSSProperties
            }
          >
            {headed && (
              <div
                className="mb-head"
                style={
                  {
                    "--mb-head-h": `${laid?.[page.piece.id].headlineHeight ?? 0}px`,
                  } as CSSProperties
                }
              >
                <Headline
                  piece={page.piece}
                  index={page.index}
                  readTime={false}
                />
              </div>
            )}
            {sections.map((section, n) => (
              <Fragment key={section.key}>
                {section.spanner && (
                  <Blocks
                    nodes={[section.spanner]}
                    className={n > 0 ? "mb-span mb-span-mid" : "mb-span"}
                  />
                )}
                <div className="mb-columns" style={{ height: section.height }}>
                  <Blocks
                    nodes={section.columns[0]}
                    className={wide ? "mb-col mb-col-wide" : "mb-col"}
                    style={
                      section.aside
                        ? { width: section.aside.textWidth }
                        : undefined
                    }
                  />
                  {section.aside ? (
                    <Blocks
                      nodes={[section.aside.block]}
                      className="mb-aside"
                      style={{ width: section.aside.width }}
                    />
                  ) : (
                    !wide && (
                      <Blocks nodes={section.columns[1]} className="mb-col" />
                    )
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
      }
      case "back":
        return <ZineBack paper={zine.back} />;
    }
  };

  const accentFor = (page: ZinePage): string => {
    if (page.kind === "opener" || page.kind === "text") {
      return accentOf(page.piece, page.index);
    }
    if (page.kind === "filler") {
      const piece = page.quote?.piece ?? page.next;
      return piece ? accentOf(piece, page.index) : coverAccent;
    }
    return coverAccent;
  };
  const drawPage = (page: ZinePage, pageIndex: number) => {
    const left = pageIndex % 2 === 1;
    const pieceId =
      page.kind === "opener" || page.kind === "text"
        ? page.piece.id
        : undefined;
    return (
      <div
        key={page.key}
        className="zn-slot"
        style={{ width: TRIM.width * scale, height: TRIM.height * scale }}
        data-at={pageIndex}
      >
        <div
          className="zn-scaler"
          style={{
            transform: `scale(${scale}) translate(${
              left ? -BLEED.outer : 0
            }px, ${-BLEED.top}px)`,
          }}
        >
          <div
            className={`mb-page mb-on zn-page ${left ? "mb-left" : "mb-right"}`}
            style={{ "--mb-accent": accentFor(page) } as CSSProperties}
            data-page={pageIndex + 1}
            data-piece-id={pieceId}
            onClick={(event) => select(event, page)}
          >
            {renderPage(page, pageIndex)}
          </div>
        </div>
      </div>
    );
  };

  const rootStyle = {
    "--mb-pw": `${SHEET.width}px`,
    "--mb-ph": `${SHEET.height}px`,
    "--mb-col-w": `${COLUMN_WIDTH}px`,
    "--mb-col-h": `${Math.floor(TEXT_HEIGHT / text.line) * text.line}px`,
    "--mb-col-gap": `${COLUMN_GAP}px`,
    "--mb-margin-top": `${MARGIN.top}px`,
    "--mb-margin-bottom": `${MARGIN.bottom}px`,
    "--mb-margin-inner": `${MARGIN.inner}px`,
    "--mb-margin-outer": `${MARGIN.outer}px`,
    "--mb-line": `${text.line}px`,
    "--zn-type": `${text.type}px`,
    "--zn-wide-type": `${text.wideType}px`,
    "--zn-bleed": `${BLEED.top}px`,
    "--zn-bleed-outer": `${BLEED.outer}px`,
  } as CSSProperties;

  // A closed zine sits in the middle, and slides aside as it opens
  const closed = shown === 0 || shown === lastSpread;
  const shift = !closed ? 0 : shown === 0 ? -0.5 : 0.5;
  const forward = !turn || turn.to > turn.from;

  return (
    <div ref={rootRef} className="zn-root" style={rootStyle} onWheel={onWheel}>
      {/* The paper's size, for the PDF. Only while a zine is open, so no
          other page of Riff prints this way. */}
      <style>{`@page { size: 8.5in 11in; margin: 0; }`}</style>
      {selection.kind === "photo" && (
        <style>{`@media screen { .zn-page[data-piece-id="${CSS.escape(selection.pieceId)}"] img[src="${CSS.escape(selection.src)}"] { outline: 8px solid #00ff66; outline-offset: -8px; } }`}</style>
      )}

      {pages ? (
        <div
          className="zn-stage"
          style={
            {
              "--mb-shift": `${shift * TRIM.width * scale}px`,
            } as CSSProperties
          }
        >
          {shown > 0 && (
            <button
              type="button"
              className="mb-arrow mb-arrow-prev"
              aria-label="Previous pages"
              onClick={() => flipTo(shown - 1)}
            >
              <span aria-hidden="true">←</span>
            </button>
          )}
          <div
            className="mb-fit"
            style={{
              width: TRIM.width * 2 * scale,
              height: TRIM.height * scale,
            }}
          >
            <div
              ref={bookRef}
              className={[
                "zn-book",
                turn
                  ? forward
                    ? "mb-turning-forward"
                    : "mb-turning-back"
                  : "",
              ].join(" ")}
            >
              {/* Every spread is here, since photos are measured on them and
                  the PDF prints them all; only one shows */}
              {Array.from({ length: lastSpread + 1 }, (_, n) => (
                <div
                  key={n}
                  className="zn-spread"
                  data-on={n === shown}
                  data-closed={closed && !turn}
                >
                  {[2 * n - 1, 2 * n].map(
                    (at) => pages[at] && drawPage(pages[at], at)
                  )}
                </div>
              ))}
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
            <div className="zn-where">
              <p role="status">
                {shown === 0
                  ? "Front cover"
                  : shown === lastSpread
                    ? "Back cover"
                    : `Pages ${2 * shown} and ${2 * shown + 1}`}
              </p>
              {shown > 1 && (
                <button type="button" onClick={() => flipTo(1)}>
                  Back to contents
                </button>
              )}
            </div>
          </div>
          {shown < lastSpread && (
            <button
              type="button"
              className="mb-arrow mb-arrow-next"
              aria-label={shown === 0 ? "Open the zine" : "Next pages"}
              onClick={() => flipTo(shown + 1)}
            >
              <span aria-hidden="true">→</span>
            </button>
          )}
        </div>
      ) : (
        <p className="zn-loading" role="status">
          Laying out your zine…
        </p>
      )}

      {/* Unseen: the editors that render each piece, and the columns the
          page-maker measures in */}
      <div className="mb-sources" aria-hidden="true">
        {pieces.map((piece) => (
          <PieceSource key={piece.id} piece={piece} onReady={handleSource} />
        ))}
      </div>
      <div className="mb-measure" aria-hidden="true">
        <div ref={column} className="mb-col" />
        <div ref={span} className="mb-span" />
        {pieces.map((piece, index) => (
          <div
            key={piece.id}
            ref={(el) => {
              headlines.current[piece.id] = el;
            }}
            className="mb-measure-headline"
          >
            <Headline piece={piece} index={index} readTime={false} />
          </div>
        ))}
      </div>
    </div>
  );
}
