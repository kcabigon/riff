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
} from "react";
import Image from "next/image";
import Avatar from "@/components/shared/Avatar";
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
import { fitToWidth, fitUntil } from "@/components/magazine/fitText";
import { buildPages, type ZinePage } from "./buildPages";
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
import type { Opener, PieceChoice, Selection, Zine } from "./types";

const NO_CHOICE: PieceChoice = {};
// Space between the two pages of a spread and the window's edges
const STAGE_PADDING = 48;
const MAX_SCALE = 1;
// Writers whose faces fit on a color cover; past that, names alone
const MAX_FACES = 8;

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
// Whether the title is on the opening page, not above the text
const titleOnOpener = (opener: Opener) =>
  opener === "color" || opener === "banner";

const positionOf = (focus?: [number, number]) =>
  focus ? `${focus[0]}% ${focus[1]}%` : undefined;

/** A photo at its full resolution: next/image would shrink it for screens. */
function FullPhoto({ src, focus }: { src: string; focus?: [number, number] }) {
  return (
    <Image
      src={src}
      alt=""
      fill
      unoptimized
      loading="eager"
      style={{ objectFit: "cover", objectPosition: positionOf(focus) }}
    />
  );
}

export default function ZinePages({
  pieces,
  zine,
  coverPhoto,
  selection,
  onSelect,
  onFacts,
}: {
  pieces: PrintedPiece[];
  zine: Zine;
  // Address of the cover's photo, if it has one
  coverPhoto: string | null;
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
  const coverAccent = ACCENTS[cover.accent % ACCENTS.length];
  const writers = useMemo(
    () => [...new Map(pieces.map((p) => [p.author.id, p.author])).values()],
    [pieces]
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
      [...pieces.map((piece) => piece.coverImage), coverPhoto].filter(
        (src): src is string => !!src
      )
    ).then((sizes) => {
      if (!cancelled) setImageSizes(sizes);
    });
    return () => {
      cancelled = true;
    };
  }, [sourcesReady, pieces, sources, coverPhoto]);

  // ── Layout: deal every piece onto pages ────────────────────────────────
  const column = useRef<HTMLDivElement>(null);
  const span = useRef<HTMLDivElement>(null);
  const headlines = useRef<Record<string, HTMLDivElement | null>>({});
  const [laid, setLaid] = useState<Record<string, LaidPiece> | null>(null);
  const [kinds, setKinds] = useState<Record<string, PieceKind>>({});
  // A piece is only laid out again when something it depends on changed
  const cache = useRef(new Map<string, { of: unknown[]; laid: LaidPiece }>());

  useLayoutEffect(() => {
    const columnEl = column.current;
    const spanEl = span.current;
    if (!sourcesReady || !imageSizes || !columnEl || !spanEl) return;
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
      cache.current.set(piece.id, { of, laid: next[piece.id] });
    }
    setKinds(read);
    setLaid(next);
  }, [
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

  // ── Fitting the cover and contents ─────────────────────────────────────
  const rootRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || !pages) return;
    const face = root.querySelector<HTMLElement>(".mb-cover");
    const name = face?.querySelector<HTMLElement>("h1");
    if (face && name) {
      const room =
        face.clientHeight - parseFloat(getComputedStyle(face).paddingBottom);
      const foot = face.lastElementChild as HTMLElement;
      const full = () =>
        foot.offsetTop + foot.offsetHeight > room + 1 ||
        name.offsetTop + name.offsetHeight > foot.offsetTop + 1;
      fitToWidth(name);
      fitUntil(name, full);
    }
    for (const list of root.querySelectorAll<HTMLElement>(".mb-contents ol")) {
      list.style.setProperty("--fit", "1");
      fitUntil(list, () => list.scrollHeight > list.clientHeight + 1, 0.45);
    }
    // (zine.cover: any change to it can change what fits)
  }, [pages, zine.cover, writers]);

  // ── What the controls need to know ─────────────────────────────────────
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || !pages || !imageSizes) return;
    // The lowest resolution each photo is printed at, in pixels per inch
    const lowest = new Map<string, SoftPhoto>();
    for (const img of root.querySelectorAll<HTMLImageElement>(".zn-page img")) {
      const src = img.getAttribute("src") ?? "";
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
    ].filter((src): src is string => !!src);
    onFacts({
      pageCount: pages.length,
      soft: [...lowest.values()].sort((a, b) => a.page - b.page),
      missing: [...new Set(wanted)].filter((src) => !imageSizes.has(src)),
      photos,
      kinds,
      openers: Object.fromEntries(pieces.map((p) => [p.id, openerOf(p)])),
    });
  }, [
    pages,
    pieces,
    photos,
    kinds,
    openerOf,
    imageSizes,
    coverPhoto,
    cover,
    onFacts,
  ]);

  // ── Room on screen ─────────────────────────────────────────────────────
  const [scale, setScale] = useState(0.5);
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const observer = new ResizeObserver(([entry]) =>
      setScale(
        Math.min(
          MAX_SCALE,
          (entry.contentRect.width - STAGE_PADDING * 2) / (TRIM.width * 2)
        )
      )
    );
    observer.observe(root);
    return () => observer.disconnect();
  }, []);

  // Choosing something beside the pages brings it into view here, and a photo
  // is followed to wherever it was sent. (Not on a click here: it's in view.)
  const clicked = useRef(false);
  const photo = selection.kind === "photo" ? selection.src : null;
  const part =
    selection.kind === "piece" || selection.kind === "photo"
      ? selection.pieceId
      : selection.kind;
  // Only a photo's pages matter here: other changes shouldn't move the view
  const followed = photo ? pages : null;
  useEffect(() => {
    if (clicked.current) {
      clicked.current = false;
      return;
    }
    if (part === "zine") return;
    const root = rootRef.current;
    const target =
      (photo &&
        root?.querySelector(
          `.zn-page[data-piece-id="${CSS.escape(part)}"] img[src="${CSS.escape(photo)}"]`
        )) ||
      root?.querySelector(`[data-part="${CSS.escape(part)}"]`);
    target?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [part, photo, followed]);

  const select = (event: MouseEvent, page: ZinePage) => {
    event.preventDefault();
    const go = (to: Selection) => {
      clicked.current = true;
      onSelect(to);
    };
    if (page.kind === "cover" || page.kind === "back" || page.kind === "note") {
      return go({ kind: page.kind });
    }
    if (page.kind === "opener") {
      return go({ kind: "piece", pieceId: page.piece.id });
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
        return go({ kind: "photo", pieceId, src });
      }
      return go({ kind: "piece", pieceId });
    }
    go({ kind: "zine" });
  };

  // ── Rendering ──────────────────────────────────────────────────────────
  const folio = (pageIndex: number, label: string) => (
    <footer className="mb-folio">
      <strong>{pageIndex + 1}</strong>
      <i className="mb-folio-mark" aria-hidden="true" />
      <span>{label}</span>
    </footer>
  );
  const names = writers.map((writer) => writer.name).join(", ");

  const renderCover = () => {
    const style = coverPhoto ? cover.style : "color";
    return (
      <div
        className={`mb-cover zn-cover zn-cover-${style} ${
          style === "photo" && cover.whiteText ? "zn-cover-white" : ""
        }`}
      >
        {style === "photo" && coverPhoto && (
          <div className="zn-cover-back">
            <FullPhoto src={coverPhoto} focus={cover.focus} />
          </div>
        )}
        <p className="mb-kicker">{cover.kicker}</p>
        <h1
          style={
            {
              "--mb-masthead-chars": Math.max(
                5,
                ...cover.name.split(/\s+/).map((w) => w.length)
              ),
            } as CSSProperties
          }
        >
          {cover.name}
        </h1>
        {style === "framed" && coverPhoto && (
          <div className="zn-cover-frame">
            <FullPhoto src={coverPhoto} focus={cover.focus} />
          </div>
        )}
        <div className="mb-cover-foot">
          <p className="mb-cover-title">{cover.title}</p>
          {cover.writers &&
            (style === "color" && writers.length <= MAX_FACES ? (
              <>
                <p className="mb-kicker mb-cover-by">Written by</p>
                <ul>
                  {writers.map((writer) => (
                    <li key={writer.id}>
                      <Avatar user={{ ...writer, username: null }} size={40} />
                      <span>{writer.name}</span>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="zn-cover-names">{names}</p>
            ))}
        </div>
      </div>
    );
  };

  const renderPage = (page: ZinePage, pageIndex: number) => {
    switch (page.kind) {
      case "cover":
        return renderCover();
      case "credits":
        return (
          <div className="mb-colophon zn-credits">
            <p className="mb-kicker">{cover.kicker}</p>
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
        // (its lower right corner is MagCloud's: a label goes there)
        return (
          <div className="mb-filler zn-back">
            <p className="mb-filler-next">{cover.name}</p>
            {zine.back && <p className="zn-back-text">{zine.back}</p>}
          </div>
        );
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
  const partOf = (page: ZinePage): string | undefined => {
    if (page.kind === "opener") return page.piece.id;
    // (a piece with no opening page starts on its first text page)
    if (page.kind === "text") return page.first ? page.piece.id : undefined;
    return page.kind;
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
        data-part={partOf(page)}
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

  // Pages in facing pairs: the cover alone, then two by two
  const spreads = pages
    ? Array.from({ length: Math.ceil((pages.length + 1) / 2) }, (_, n) =>
        [2 * n - 1, 2 * n].filter((at) => at >= 0 && at < pages.length)
      )
    : [];

  return (
    <div ref={rootRef} className="zn-root" style={rootStyle}>
      {/* The paper's size, for the PDF. Only while a zine is open, so no
          other page of Riff prints this way. */}
      <style>{`@page { size: 8.5in 11in; margin: 0; }`}</style>
      {selection.kind === "photo" && (
        <style>{`@media screen { .zn-page[data-piece-id="${CSS.escape(selection.pieceId)}"] img[src="${CSS.escape(selection.src)}"] { outline: 8px solid #00ff66; outline-offset: -8px; } }`}</style>
      )}

      {pages ? (
        spreads.map((spread) => (
          <div key={spread[0]} className="zn-spread">
            {spread.map((at) => drawPage(pages[at], at))}
          </div>
        ))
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
