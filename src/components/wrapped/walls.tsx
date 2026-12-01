"use client";

import Image from "next/image";
import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import PieceCard from "@/components/riffs/PieceCard";
import type { WrappedPerson, WrappedPiece } from "@/lib/wrapped";

// ── The library: every piece, at its real 4:5 cover shape ───────────────────
// Up to nine fit as a still grid. Past that, three columns scroll past each
// other (the middle one the other way) on an endless loop, so the whole
// library goes by.

const STILL_MAX = 9;
const SECONDS_PER_TILE = 2.6;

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
          gridTemplateColumns: "repeat(3, 1fr)",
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
              size="small"
            />
          </div>
        ))}
      </div>
    );
  }

  const columns = [0, 1, 2].map((c) => pieces.filter((_, i) => i % 3 === c));

  return (
    <div
      aria-label={`All ${pieces.length} pieces`}
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(3, 1fr)",
        gap: 8,
        marginTop: 32,
        height: "min(52vh, 480px)",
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
                    size="small"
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
