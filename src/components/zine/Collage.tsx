"use client";

// The punk cover: a name in cut-out letters over photocopied photos, torn and
// taped down.

import type { CSSProperties, ReactNode } from "react";
import { FullPhoto } from "./FullPhoto";
import { between, randomFrom, torn } from "./chance";
import { MAX_GRID } from "./covers";
import { useInked } from "./photoInk";

const LETTER_FONTS: CSSProperties[] = [
  { fontFamily: "var(--font-dm-serif-text), serif" },
  { fontFamily: "var(--font-dm-sans), sans-serif", fontWeight: 700 },
  {
    fontFamily: "var(--font-playfair), serif",
    fontStyle: "italic",
    fontWeight: 700,
  },
  { fontFamily: "var(--font-roboto-slab), serif", fontWeight: 700 },
  { fontFamily: "var(--font-source-code-pro), monospace", fontWeight: 700 },
];
// Paper and ink of the cut-out letters
const LETTER_PAPERS = [
  ["#FFFFFF", "#000000"],
  ["#000000", "#FFFFFF"],
  ["#EECF01", "#000000"],
  ["#C01582", "#FFFFFF"],
  ["#01EFFC", "#000000"],
  ["#FF6B35", "#000000"],
];

/** A name in letters cut out of other magazines. */
export function CutOutLetters({
  text,
  seed,
  colorSeed,
  background,
}: {
  text: string;
  // For the shapes, and for the colors
  seed: number;
  colorSeed: number;
  // What they're stuck on, so none is the same color
  background: string;
}) {
  const random = randomFrom(seed);
  const randomColor = randomFrom(colorSeed + 201);
  const papers = LETTER_PAPERS.filter(([paper]) => paper !== background);
  let last = -1;
  return text
    .split(/\s+/)
    .filter(Boolean)
    .map((word, n) => (
      // eslint-disable-next-line react/no-array-index-key -- a word is its place in the name
      <span key={n} className="zn-ransom-word">
        {[...word].map((letter, at) => {
          // (never two of a color in a row)
          let pick = Math.floor(randomColor() * papers.length);
          if (pick === last) pick = (pick + 1) % papers.length;
          last = pick;
          const [paper, ink] = papers[pick];
          return (
            <span
              // eslint-disable-next-line react/no-array-index-key -- as is a letter
              key={at}
              className="zn-ransom-letter"
              style={{
                ...LETTER_FONTS[Math.floor(random() * LETTER_FONTS.length)],
                background: paper,
                color: ink,
                fontSize: `${between(random, 0.86, 1.12).toFixed(2)}em`,
                transform: `translateY(${between(random, -0.05, 0.05).toFixed(3)}em) rotate(${between(random, -6, 6).toFixed(1)}deg)`,
                clipPath: torn(random, 2, 7),
              }}
            >
              {random() < 0.75 ? letter.toUpperCase() : letter}
            </span>
          );
        })}
      </span>
    ));
}

// Where the photos go, by how many: left, top, width and height in percent of
// the space under the name
const SPOTS: Record<number, [number, number, number, number][]> = {
  2: [
    [-4, 0, 68, 62],
    [36, 40, 68, 62],
  ],
  3: [
    [-4, 0, 60, 56],
    [50, 6, 56, 50],
    [14, 50, 70, 54],
  ],
  4: [
    [-4, -2, 56, 52],
    [48, 4, 58, 46],
    [-3, 47, 52, 55],
    [43, 44, 62, 56],
  ],
  5: [
    [-4, -2, 50, 50],
    [58, 0, 48, 42],
    [-4, 50, 46, 52],
    [62, 44, 44, 56],
    [28, 22, 48, 56],
  ],
  6: [
    [-4, -2, 48, 42],
    [58, -1, 48, 42],
    [-4, 62, 46, 42],
    [56, 60, 50, 44],
    [-3, 34, 42, 34],
    [32, 24, 50, 52],
  ],
};

/** A photo off the copier, on torn paper. */
function Scrap({
  src,
  focus,
  paper,
  edge,
  inner,
  small,
}: {
  src: string;
  focus?: [number, number];
  paper: string;
  edge: string;
  inner: string;
  small: boolean;
}) {
  const drawn = useInked(src, "#000000", paper, { dots: true, small });
  return (
    <div className="zn-scrap-paper" style={{ clipPath: edge }}>
      <div className="zn-cover-photo" style={{ clipPath: inner }}>
        <FullPhoto src={src} focus={focus} drawn={drawn} />
      </div>
    </div>
  );
}

export default function Collage({
  photos,
  focus,
  seed,
  accent,
  small,
  children,
}: {
  photos: string[];
  focus: Record<string, [number, number]>;
  seed: number;
  // The color some of the copies are printed on
  accent: string;
  // Drawn as a small preview
  small: boolean;
  children: ReactNode;
}) {
  const random = randomFrom(seed + 101);
  const spots = SPOTS[photos.length] ?? SPOTS[MAX_GRID];
  return (
    <div className="zn-collage">
      {photos.slice(0, MAX_GRID).map((src, n) => {
        const [left, top, width, height] = spots[n];
        return (
          <div
            key={src}
            className="zn-scrap"
            style={{
              left: `${left + between(random, -2, 2)}%`,
              top: `${top + between(random, -2, 2)}%`,
              width: `${width}%`,
              height: `${height}%`,
              transform: `rotate(${between(random, -7, 7).toFixed(1)}deg)`,
            }}
          >
            <Scrap
              src={src}
              focus={focus[src]}
              paper={n % 3 === 1 ? accent : "#FFFFFF"}
              edge={torn(random, 14, 2.4)}
              inner={torn(random, 14, 2)}
              small={small}
            />
            <i
              className="zn-tape"
              style={{
                left: `${between(random, 25, 60)}%`,
                transform: `rotate(${between(random, -14, 14).toFixed(1)}deg)`,
              }}
            />
          </div>
        );
      })}
      {children}
    </div>
  );
}
