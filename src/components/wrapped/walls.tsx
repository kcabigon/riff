"use client";

import Image from "next/image";
import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import PieceCard from "@/components/riffs/PieceCard";
import CompletedRiffCard from "@/components/riffs/CompletedRiffCard";
import type { WrappedPerson, WrappedPiece, WrappedRiff } from "@/lib/wrapped";

// ── The library: every piece, at its real 4:5 cover shape ───────────────────
// Up to six fit as a still grid. Past that, two columns scroll past each
// other (the second one the other way) on an endless loop, so the whole
// library goes by.

const STILL_MAX = 6;
const SECONDS_PER_TILE = 3.2;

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
  return (
    <PieceCard
      piece={{
        id: piece.id,
        title: piece.title,
        coverImage: piece.coverImage,
        author: {
          id: author.id,
          name: author.fullName ?? author.name,
          avatarUrl: author.avatarUrl,
        },
      }}
      isRead
      size={size}
    />
  );
}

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
          <div
            key={p.id}
            className="wr-pop"
            style={{ "--d": `${350 + i * 70}ms` } as CSSProperties}
          >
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
          style={
            { "--d": `${300 + c * 150}ms`, overflow: "hidden" } as CSSProperties
          }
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

// ── The mosaic: every image, tiled in ────────────────────────────────────────
// Picks the most columns it needs so all of them fit the space at once, then
// tiles them in in a scattered order over about two seconds.

const TILE_IN_MS = 1900;

function gapFor(columns: number) {
  return columns <= 6 ? 6 : columns <= 10 ? 3 : 2;
}

// Fewest columns (biggest tiles) at which every image fits in width × height
function fitColumns(count: number, width: number, height: number) {
  for (let cols = 3; cols <= 40; cols++) {
    const gap = gapFor(cols);
    const size = (width - gap * (cols - 1)) / cols;
    const rows = Math.ceil(count / cols);
    if (rows * size + gap * (rows - 1) <= height) return cols;
  }
  return 40;
}

// A stable scatter, so tiles arrive all over the grid instead of row by row
function scatter(i: number) {
  const x = Math.sin(i * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

export function ImageMosaic({ images }: { images: string[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [columns, setColumns] = useState<number | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const height = Math.min(window.innerHeight * 0.55, 560);
      setColumns(fitColumns(images.length, el.clientWidth, height));
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [images.length]);

  const gap = columns ? gapFor(columns) : 0;
  const small = (columns ?? 0) > 6;

  return (
    <div ref={ref} style={{ marginTop: 32 }}>
      {columns && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: `repeat(${columns}, 1fr)`,
            gap,
          }}
        >
          {images.map((src, i) => (
            <div
              key={src}
              className="wr-pop"
              style={
                {
                  "--d": `${300 + Math.round(scatter(i) * TILE_IN_MS)}ms`,
                  position: "relative",
                  aspectRatio: "1",
                  border: small ? "1px solid #FFFFFF" : "2px solid #FFFFFF",
                  overflow: "hidden",
                  background: "#808080",
                } as CSSProperties
              }
            >
              <Image
                src={src}
                alt=""
                fill
                sizes={small ? "64px" : "160px"}
                style={{ objectFit: "cover" }}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── The year's riffs as reveal cards ─────────────────────────────────────────
// The same cover-strip card the app shows for a revealed riff, laid out by
// what actually fits the screen, so a card never shows twice side by side:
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
  // The screen's width decides the layout; measured after mount
  const [screen, setScreen] = useState<number | null>(null);
  useLayoutEffect(() => {
    const measure = () => setScreen(window.innerWidth);
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  const card = (r: WrappedRiff) => (
    <div style={{ width: REEL_CARD, flexShrink: 0 }}>
      <CompletedRiffCard
        riff={{
          id: r.id,
          title: r.rawTitle,
          volumeNumber: r.volumeNumber,
          status: "REVEALED",
          createdAt: new Date(r.deadline ?? 0),
        }}
        pieces={r.covers}
        interactive={false}
        shadowColor={accent}
      />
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

  if (screen === null)
    return <div style={{ ...bleed, height: (REEL_CARD * 4) / 5 + 8 }} />;

  const room = screen - REEL_SIDES;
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
          <div
            key={r.id}
            className="wr-drop-plain"
            style={{ "--d": `${350 + i * 120}ms` } as CSSProperties}
          >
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
        <div
          key={row[0].id}
          className="wr-rise"
          style={{ "--d": `${300 + r * 200}ms` } as CSSProperties}
        >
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
  const shown = pieces.slice(0, 4);
  return (
    <div style={{ display: "flex", marginTop: 32, paddingLeft: 8 }}>
      {shown.map((p, i) => (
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
            style={
              {
                "--d": `${500 + i * 120}ms`,
                boxShadow: "4px 4px 0 0 #000000",
              } as CSSProperties
            }
          >
            <WrappedPieceCard piece={p} author={author} size="small" />
          </div>
        </div>
      ))}
    </div>
  );
}
