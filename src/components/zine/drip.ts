// The Riff logo's drip, for any words: the letters run down the page through
// Riff's colors. It's drawn as text shadows so it prints as sharp as type.

const COLORS = ["#C01582", "#EECF01", "#01EFFC", "#955CB5"];
// For one that would disappear into the background
const SPARE = "#00FF66";

const STEPS = 308;
const STEPS_A_COLOR = 71;
// Diagonally they show along the edges, so there are more of them
const DIAGONAL_STEPS = 440;
const DIAGONAL_STEPS_A_COLOR = 80;

/**
 * The text-shadow that makes type drip, straight down or, like the wordmark's,
 * down to the right. Each step is --drip long (zine.css): finer than the
 * thinnest stroke of a letter, so that they run together.
 */
export function drip(background: string, diagonal = false): string {
  const colors = COLORS.map((color) =>
    color === background.toUpperCase() ? SPARE : color
  );
  const steps = diagonal ? DIAGONAL_STEPS : STEPS;
  const each = diagonal ? DIAGONAL_STEPS_A_COLOR : STEPS_A_COLOR;
  return Array.from({ length: steps }, (_, n) => {
    const color = Math.min(colors.length - 1, Math.floor(n / each));
    const down = `calc(${n + 1} * var(--drip))`;
    return `${diagonal ? down : 0} ${down} 0 ${colors[color]}`;
  }).join(",");
}
