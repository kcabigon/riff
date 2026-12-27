// The Riff logo's drip, for any words: the letters run down the page through
// Riff's colors. It's drawn as text shadows so it prints as sharp as type.

import type { CSSProperties } from "react";
import { inkOn } from "./covers";

const COLORS = ["#C01582", "#EECF01", "#01EFFC", "#955CB5"];
// For one that would disappear into the background
const SPARE = "#00FF66";

const STEPS = 308;
const STEPS_A_COLOR = 71;
// Diagonally they show along the edges, so there are more of them
const DIAGONAL_STEPS = 440;
const DIAGONAL_STEPS_A_COLOR = 80;

/** A shadow so many steps down the drip, and off to the side by some of the
 * line's thickness. Each step is --drip long (zine.css): finer than the
 * thinnest stroke of a letter, so that they run together. */
const shadow = (step: number, diagonal: boolean, [x, y]: number[] = [0, 0]) => {
  const at = (steps: number, lines: number) =>
    `calc(${steps} * var(--drip) + ${lines} * var(--line, 0px))`;
  return `${at(diagonal ? step : 0, x)} ${at(step, y)} 0`;
};

// Where the line shows: on both sides of the drip, and around its end
const SIDES = [
  [-1, 0],
  [1, 0],
];
const END = [
  [-0.7, 0.7],
  [0, 1],
  [0.7, 0.7],
];
const DIAGONAL_SIDES = [
  [0.7, -0.7],
  [-0.7, 0.7],
];
const DIAGONAL_END = [
  [1, 0],
  [0.7, 0.7],
  [0, 1],
];

/**
 * What makes a heading drip, straight down or, like the wordmark's, down to
 * the right. A thin line goes around the word and its drip together, as on the
 * landing page: black around light letters and white around dark ones. The
 * heading needs data-drips and, for the line, its words in data-text.
 */
export function drip(
  background: string,
  color: string,
  diagonal = false
): CSSProperties {
  const colors = COLORS.map((c) =>
    c === background.toUpperCase() ? SPARE : c
  );
  const each = diagonal ? DIAGONAL_STEPS_A_COLOR : STEPS_A_COLOR;
  const steps = diagonal ? DIAGONAL_STEPS : STEPS;
  const all = Array.from({ length: steps }, (_, n) => n);
  const line = [
    ...all.flatMap((n) =>
      (diagonal ? DIAGONAL_SIDES : SIDES).map((side) =>
        shadow(n + 1, diagonal, side)
      )
    ),
    ...(diagonal ? DIAGONAL_END : END).map((end) =>
      shadow(steps, diagonal, end)
    ),
  ];
  return {
    color,
    textShadow: all
      .map((n) => {
        const now = Math.min(colors.length - 1, Math.floor(n / each));
        return `${shadow(n + 1, diagonal)} ${colors[now]}`;
      })
      .join(","),
    // (zine.css draws the line with these; its shadows are in its own color)
    "--outline": inkOn(color),
    "--outline-drip": line.join(","),
  } as CSSProperties;
}
