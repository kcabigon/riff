"use client";

// The scrapbook cover: prints taped onto graph paper, with handwriting and
// doodles. Like the collage, it's set by saved numbers.

import type { ReactNode } from "react";
import { FullPhoto } from "./FullPhoto";
import { between, randomFrom, shuffled, torn } from "./chance";
import { MAX_COLLAGE, PAPER_COLORS } from "./covers";

// Where the prints go, by how many: left, top, width and height in percent of
// the space under the name, and how far each is turned
const SPOTS: Record<number, [number, number, number, number, number][]> = {
  2: [
    [4, 1, 52, 60, -4],
    [43, 34, 51, 60, 3],
  ],
  3: [
    [3, -1, 47, 50, -4],
    [51, 3, 44, 48, 4],
    [24, 45, 50, 49, -2],
  ],
  4: [
    [3, -2, 46, 48, -4],
    [50, 1, 45, 46, 3],
    [4, 46, 44, 46, 3],
    [48, 46, 47, 47, -3],
  ],
  5: [
    [4, -1, 46, 48, -3],
    [51, 1, 44, 47, 3],
    [1, 51, 35, 46, 3],
    [33, 49, 34, 46, -2],
    [64, 51, 33, 46, 4],
  ],
  6: [
    [2, 0, 34, 47, -4],
    [33, -2, 34, 47, 2],
    [64, 1, 33, 46, -3],
    [1, 51, 35, 46, 3],
    [33, 49, 34, 46, -2],
    [64, 51, 33, 46, 4],
  ],
};

// Drawn with a marker, on a 100 by 100 square
const DOODLES = {
  star: "M50 8 L62 38 L94 40 L69 60 L78 92 L50 74 L22 92 L31 60 L6 40 L38 38 Z",
  heart:
    "M50 88 C20 64 6 46 12 28 C18 10 42 12 50 34 C58 12 82 10 88 28 C94 46 80 64 50 88 Z",
  swirl:
    "M50 52 C54 44 64 50 60 60 C54 72 36 66 36 50 C36 30 62 26 74 42 C88 62 68 88 44 84 C16 78 10 44 28 24",
  zigzag: "M4 62 L20 34 L34 64 L50 34 L64 64 L80 34 L96 62",
  rays: "M50 34 V6 M64 40 L84 20 M70 54 L96 52 M36 40 L16 20 M30 54 L4 52",
  crown: "M10 80 L6 28 L30 52 L50 16 L70 52 L94 28 L90 80 Z",
};
// Around the prints' edges: left, top and size in percent of the whole cover
const DOODLE_SPOTS = [
  [81, 23, 11],
  [3, 59, 8],
  [89, 59, 8],
];

export default function Scrapbook({
  photos,
  focus,
  captions,
  seed,
  colorSeed,
  background,
  children,
}: {
  photos: string[];
  focus: Record<string, [number, number]>;
  // What's written under each print
  captions: Record<string, string>;
  // For the arrangement, and for the colors
  seed: number;
  colorSeed: number;
  background: string;
  children: ReactNode;
}) {
  const random = randomFrom(seed + 301);
  const colors = shuffled(
    PAPER_COLORS.filter((color) => color !== background),
    randomFrom(colorSeed + 401)
  );
  const colorAt = (n: number) => colors[n % colors.length];
  const spots = SPOTS[photos.length] ?? SPOTS[MAX_COLLAGE];
  const doodles = shuffled(Object.entries(DOODLES), random);
  return (
    <div className="zn-scrapbook">
      {/* Scraps of colored paper under the prints */}
      {[
        [-4, 36, 46, 26],
        [58, 44, 48, 30],
        [-5, 74, 58, 32],
      ].map(([left, top, width, height], n) => (
        <i
          key={top}
          className="zn-paper"
          style={{
            left: `${left}%`,
            top: `${top}%`,
            width: `${width}%`,
            height: `${height}%`,
            background: colorAt(n + 1),
            transform: `rotate(${between(random, -8, 8).toFixed(1)}deg)`,
            clipPath: torn(random, 12, 4),
          }}
        />
      ))}
      <div className="zn-prints">
        {photos.slice(0, MAX_COLLAGE).map((src, n) => {
          const [left, top, width, height, turn] = spots[n];
          const taped = random() < 0.65;
          return (
            <div
              key={src}
              className="zn-print"
              data-corners={!taped}
              style={{
                left: `${left + between(random, -1, 1)}%`,
                top: `${top + between(random, -1, 1)}%`,
                width: `${width}%`,
                height: `${height}%`,
                transform: `rotate(${(turn + between(random, -2.5, 2.5)).toFixed(1)}deg)`,
              }}
            >
              <div className="zn-cover-photo">
                <FullPhoto src={src} focus={focus[src]} />
              </div>
              <p>{captions[src]}</p>
              {taped && (
                <i
                  className="zn-washi"
                  style={{
                    left: `${between(random, 20, 50)}%`,
                    background: colorAt(n),
                    transform: `rotate(${between(random, -9, 9).toFixed(1)}deg)`,
                  }}
                />
              )}
            </div>
          );
        })}
      </div>
      {DOODLE_SPOTS.map(([left, top, size], n) => {
        const [kind, path] = doodles[n];
        const filled = kind === "star" || kind === "heart" || kind === "crown";
        return (
          <svg
            key={kind}
            className="zn-doodle"
            viewBox="-6 -6 112 112"
            style={{
              left: `${left}%`,
              top: `${top}%`,
              width: `${size}%`,
              transform: `rotate(${between(random, -18, 18).toFixed(1)}deg)`,
            }}
            aria-hidden="true"
          >
            <path d={path} fill={filled ? colorAt(n + 2) : "none"} />
          </svg>
        );
      })}
      {children}
    </div>
  );
}
