"use client";

import Image from "next/image";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import PieceCard from "@/components/riffs/PieceCard";
import CompletedRiffCard from "@/components/riffs/CompletedRiffCard";
import type { WrappedPerson, WrappedPiece, WrappedRiff } from "@/lib/wrapped";

// ── Shared bits ──────────────────────────────────────────────────────────────

// Sets an element's entrance delay (the --d every wr-* animation reads)
export function delay(ms: number): CSSProperties {
  return { "--d": `${ms}ms` } as CSSProperties;
}

// A Wrapped person in the shape Avatar, AvatarStack and PieceCard take
export function avatarUserOf(person: WrappedPerson) {
  return {
    id: person.id,
    name: person.fullName ?? person.name,
    username: person.username,
    avatarUrl: person.avatarUrl,
  };
}

// The window's size, measured after mount and kept current on resize
function useWindowSize() {
  const [size, setSize] = useState<{ width: number; height: number } | null>(
    null
  );
  useLayoutEffect(() => {
    const measure = () =>
      setSize({ width: window.innerWidth, height: window.innerHeight });
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);
  return size;
}

// A stable scatter, so tiles arrive all over the grid instead of row by row
function scatter(i: number) {
  const x = Math.sin(i * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

// ── Cards from the app ───────────────────────────────────────────────────────

// A piece's cover exactly as the app draws it (PieceCard): the photo under a
// dark overlay, the title centered, the writer's avatar at the bottom, and a
// pastel placeholder when there's no cover
export function WrappedPieceCard({
  piece,
  author,
  size,
}: {
  piece: WrappedPiece;
  author: WrappedPerson;
  size: "medium" | "small";
}) {
  const { id, name, avatarUrl } = avatarUserOf(author);
  return (
    <PieceCard
      piece={{
        id: piece.id,
        title: piece.title,
        coverImage: piece.coverImage,
        author: { id, name, avatarUrl },
      }}
      isRead
      size={size}
    />
  );
}

// A riff as the app's reveal card (its pieces' covers under its title band),
// display only, with the slide's accent as its shadow
export function WrappedRiffCard({
  riff,
  accent,
}: {
  riff: WrappedRiff;
  accent: string;
}) {
  return (
    <CompletedRiffCard
      riff={{
        id: riff.id,
        title: riff.rawTitle,
        volumeNumber: riff.volumeNumber,
        status: "REVEALED",
        createdAt: new Date(riff.deadline ?? 0),
      }}
      pieces={riff.covers}
      interactive={false}
      shadowColor={accent}
    />
  );
}

// ── The library: every piece, at its real 4:5 cover shape ───────────────────
// Up to six fit as a still grid. Past that, two columns scroll past each
// other (the second one the other way) on an endless loop, so the whole
// library goes by.

const STILL_MAX = 6;
const SECONDS_PER_TILE = 3.2;

export function LibraryWall({
  pieces,
  person,
}: {
  pieces: WrappedPiece[];
  person: (id: string) => WrappedPerson;
}) {
  if (pieces.length <= STILL_MAX) {
    return (
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(2, 1fr)",
          gap: 8,
          marginTop: 32,
        }}
      >
        {pieces.map((p, i) => (
          <div key={p.id} className="wr-pop" style={delay(350 + i * 70)}>
            <WrappedPieceCard
              piece={p}
              author={person(p.authorId)}
              size="medium"
            />
          </div>
        ))}
      </div>
    );
  }

  const columns = [0, 1].map((c) => pieces.filter((_, i) => i % 2 === c));

  return (
    <div
      aria-label={`All ${pieces.length} pieces`}
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(2, 1fr)",
        gap: 8,
        marginTop: 32,
        height: "min(60vh, 560px)",
        overflow: "hidden",
      }}
    >
      {columns.map((column, c) => (
        <div
          key={column[0].id}
          className="wr-rise"
          style={{ ...delay(300 + c * 150), overflow: "hidden" }}
        >
          {/* The list twice, scrolled by half its height, loops seamlessly */}
          <div
            className="wr-ticker"
            style={
              {
                "--ticker-duration": `${column.length * SECONDS_PER_TILE}s`,
                // Start each column at a different point in its loop
                animationDelay: `${-c * SECONDS_PER_TILE * 1.3}s`,
                animationDirection: c === 1 ? "reverse" : "normal",
              } as CSSProperties
            }
          >
            {[0, 1].map((copy) =>
              column.map((p) => (
                <div
                  key={`${copy}-${p.id}`}
                  aria-hidden={copy === 1}
                  style={{ paddingBottom: 8 }}
                >
                  <WrappedPieceCard
                    piece={p}
                    author={person(p.authorId)}
                    size="medium"
                  />
                </div>
              ))
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Swapping tiles: the Images slide, the intro wall and Home's card ─────────

const SWAP_START_MS = 2400; // after the tiles have arrived
const SWAP_MIN_MS = 350;
const SWAP_MAX_MS = 900;

interface Slot {
  src: string;
  prev: string | null; // what it showed before, left underneath as it fades
}

// A grid of `capacity` tiles over a list of images. With fewer images than
// tiles they repeat to fill it; with more, one tile at a time swaps to the
// next image not on screen, at uneven intervals, working through them all.
// Swapping waits while the tab is hidden.
export function useTileSwap(
  images: string[],
  capacity: number,
  startMs = SWAP_START_MS
): Slot[] {
  const [slots, setSlots] = useState<Slot[]>([]);

  useEffect(() => {
    setSlots(
      images.length && capacity
        ? Array.from({ length: capacity }, (_, i) => ({
            src: images[i % images.length],
            prev: null,
          }))
        : []
    );
  }, [images, capacity]);

  // The latest slots, so a swap can be worked out outside the state updater
  // (React may run updaters twice, which would skip images)
  const slotsRef = useRef(slots);
  useEffect(() => {
    slotsRef.current = slots;
  }, [slots]);

  useEffect(() => {
    if (!capacity || images.length <= capacity) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let next = capacity;
    let lastSlot = -1;
    let timer = 0;
    const swap = () => {
      const current = slotsRef.current;
      if (!document.hidden && current.length) {
        const shown = new Set(current.map((s) => s.src));
        let src = images[next % images.length];
        for (let tries = 0; shown.has(src) && tries < images.length; tries++) {
          next++;
          src = images[next % images.length];
        }
        next++;
        let slot = Math.floor(Math.random() * current.length);
        if (slot === lastSlot) slot = (slot + 1) % current.length;
        lastSlot = slot;
        const updated = current.map((s, i) =>
          i === slot ? { src, prev: s.src } : s
        );
        slotsRef.current = updated;
        setSlots(updated);
      }
      timer = window.setTimeout(
        swap,
        SWAP_MIN_MS + Math.random() * (SWAP_MAX_MS - SWAP_MIN_MS)
      );
    };
    timer = window.setTimeout(swap, startMs);
    return () => window.clearTimeout(timer);
  }, [capacity, images, startMs]);

  return slots;
}

// One tile: the new image fades in (wr-swap) over the one it replaces. The
// tile itself stays put, so callers key it by position.
export function SwapTile({
  slot,
  sizes,
  className,
  style,
}: {
  slot: Slot;
  sizes: string;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <div
      className={className}
      style={{ position: "relative", overflow: "hidden", ...style }}
    >
      {slot.prev && (
        <Image
          src={slot.prev}
          alt=""
          fill
          sizes={sizes}
          style={{ objectFit: "cover" }}
        />
      )}
      <div
        key={slot.src}
        className={slot.prev ? "wr-swap" : undefined}
        style={{ position: "absolute", inset: 0 }}
      >
        <Image
          src={slot.src}
          alt=""
          fill
          sizes={sizes}
          style={{ objectFit: "cover" }}
        />
      </div>
    </div>
  );
}

// The Images slide and the intro wall show the same images: one size hint,
// so each is optimized and downloaded once
const STORY_TILE_SIZES = "200px";

// ── The mosaic: every image, at a size you can see ───────────────────────────
// Tiles are sized to be looked at (about 110–140px), as many as fill the
// space; with more images than that, they swap through all of them.

const TILE_IN_MS = 1600;
const MOSAIC_GAP = 6;

export function ImageMosaic({ images }: { images: string[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const screen = useWindowSize();
  const [grid, setGrid] = useState<{ cols: number; capacity: number } | null>(
    null
  );

  // Fit the grid to the space: columns from the width, rows from the height
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !screen) return;
    const width = el.clientWidth;
    const height = Math.min(screen.height * 0.58, 600);
    const target = width < 500 ? 108 : 140;
    const cols = Math.max(
      3,
      Math.floor((width + MOSAIC_GAP) / (target + MOSAIC_GAP))
    );
    const size = (width - MOSAIC_GAP * (cols - 1)) / cols;
    const rows = Math.max(
      2,
      Math.floor((height + MOSAIC_GAP) / (size + MOSAIC_GAP))
    );
    setGrid({ cols, capacity: Math.min(images.length, cols * rows) });
  }, [images, screen]);

  const slots = useTileSwap(images, grid?.capacity ?? 0);

  return (
    // Wider than the text column (up to 880px) so big tiles still come in
    // numbers on a laptop; centered on the column
    <div
      ref={ref}
      style={{
        marginTop: 32,
        width: "min(calc(100vw - 48px), 880px)",
        marginLeft: "calc(50% - min(50vw - 24px, 440px))",
      }}
    >
      {grid && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: `repeat(${grid.cols}, 1fr)`,
            gap: MOSAIC_GAP,
          }}
        >
          {slots.map((slot, i) => (
            <SwapTile
              // The slot stays; only the image inside it changes
              // eslint-disable-next-line react/no-array-index-key
              key={i}
              slot={slot}
              sizes={STORY_TILE_SIZES}
              className="wr-pop"
              style={{
                ...delay(300 + Math.round(scatter(i) * TILE_IN_MS)),
                aspectRatio: "1",
                border: "2px solid #FFFFFF",
                background: "#808080",
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// ── Full-screen wall: the intro's backdrop ───────────────────────────────────
// The club's images at 4:5, edge to edge, sized so a laptop shows about seven
// across and a phone four. They tile in when the story opens, then swap.

const WALL_TILE_DESKTOP = 180;
const WALL_TILE_PHONE = 110;

export function FullScreenWall({ images }: { images: string[] }) {
  const screen = useWindowSize();
  const slotsWanted = (() => {
    if (!screen) return null;
    const target = screen.width < 768 ? WALL_TILE_PHONE : WALL_TILE_DESKTOP;
    const cols = Math.max(3, Math.round(screen.width / target));
    const rows = Math.ceil(screen.height / ((screen.width / cols) * 1.25));
    return { cols, capacity: cols * rows };
  })();
  const slots = useTileSwap(images, slotsWanted?.capacity ?? 0, 2200);

  if (!slotsWanted) return null;
  return (
    <div
      aria-hidden="true"
      style={{
        position: "absolute",
        inset: 0,
        overflow: "hidden",
        display: "grid",
        gridTemplateColumns: `repeat(${slotsWanted.cols}, 1fr)`,
        alignContent: "start",
        gap: 2,
        background: "#000000",
      }}
    >
      {slots.map((slot, i) => (
        <SwapTile
          // The slot stays; only the image inside it changes
          // eslint-disable-next-line react/no-array-index-key
          key={i}
          slot={slot}
          sizes={STORY_TILE_SIZES}
          className="wr-pop"
          style={{
            ...delay(Math.round(scatter(i) * 1400)),
            aspectRatio: "4 / 5",
            background: "#000000",
          }}
        />
      ))}
    </div>
  );
}

// ── The year's riffs as reveal cards ─────────────────────────────────────────
// Laid out by what actually fits the screen, so a card never shows twice side
// by side:
// - all of them fit across → one still, centered row
// - enough to overflow the screen twice → two rows running opposite ways
// - otherwise → one row running past

const REEL_CARD = 280;
const REEL_GAP = 24;
const REEL_SIDES = 48; // breathing room at the screen edges
const SECONDS_PER_CARD = 4;

const rowWidth = (count: number) => count * (REEL_CARD + REEL_GAP) - REEL_GAP;

export function RiffReel({
  riffs,
  accent,
}: {
  riffs: WrappedRiff[];
  accent: string;
}) {
  const screen = useWindowSize();

  const card = (r: WrappedRiff) => (
    <div style={{ width: REEL_CARD, flexShrink: 0 }}>
      <WrappedRiffCard riff={r} accent={accent} />
    </div>
  );

  // Full screen width, past the text column
  const bleed: CSSProperties = {
    width: "100vw",
    marginLeft: "calc(50% - 50vw)",
    marginTop: 32,
    overflow: "hidden",
    paddingBottom: 8,
  };

  if (!screen)
    return <div style={{ ...bleed, height: (REEL_CARD * 4) / 5 + 8 }} />;

  const room = screen.width - REEL_SIDES;
  if (rowWidth(riffs.length) <= room) {
    return (
      <div
        style={{
          ...bleed,
          display: "flex",
          justifyContent: "center",
          gap: REEL_GAP,
        }}
      >
        {riffs.map((r, i) => (
          <div key={r.id} className="wr-rise" style={delay(350 + i * 120)}>
            {card(r)}
          </div>
        ))}
      </div>
    );
  }

  // Two rows only if even the shorter one overflows the screen
  const twoRows = rowWidth(Math.floor(riffs.length / 2)) > room;
  const rows = twoRows
    ? [0, 1].map((row) => riffs.filter((_, i) => i % 2 === row))
    : [riffs];

  return (
    <div
      aria-label={`All ${riffs.length} riffs`}
      style={{ ...bleed, display: "flex", flexDirection: "column", gap: 24 }}
    >
      {rows.map((row, r) => (
        <div key={row[0].id} className="wr-rise" style={delay(300 + r * 200)}>
          {/* The row twice, moved by half: since one copy is already wider
              than the screen, the loop never shows a card twice at once */}
          <div
            className="wr-reel"
            style={
              {
                "--reel-duration": `${row.length * SECONDS_PER_CARD}s`,
                animationDirection: r === 1 ? "reverse" : "normal",
              } as CSSProperties
            }
          >
            {[0, 1].map((copy) =>
              row.map((riff) => (
                <div
                  key={`${copy}-${riff.id}`}
                  aria-hidden={copy === 1}
                  style={{ paddingRight: REEL_GAP }}
                >
                  {card(riff)}
                </div>
              ))
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

// ── A writer's covers, fanned like a hand of cards ───────────────────────────
const FAN_TILT = [-7, -2, 3, 8];

export function CoverFan({
  pieces,
  author,
}: {
  pieces: WrappedPiece[];
  author: WrappedPerson;
}) {
  return (
    <div style={{ display: "flex", marginTop: 32, paddingLeft: 8 }}>
      {pieces.slice(0, 4).map((p, i) => (
        // The tilt sits on a wrapper: the pop-in animation owns the inner
        // element's transform
        <div
          key={p.id}
          style={{
            width: 116,
            flexShrink: 0,
            marginLeft: i === 0 ? 0 : -36,
            transform: `rotate(${FAN_TILT[i]}deg)`,
            zIndex: i,
          }}
        >
          <div
            className="wr-pop"
            style={{
              ...delay(500 + i * 120),
              boxShadow: "4px 4px 0 0 #000000",
            }}
          >
            <WrappedPieceCard piece={p} author={author} size="small" />
          </div>
        </div>
      ))}
    </div>
  );
}
