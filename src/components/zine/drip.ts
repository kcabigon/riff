// The Riff logo's drip, for any words: the letters run down the page through
// Riff's colors. It's drawn as text shadows so it prints as sharp as type.

const COLORS = ["#C01582", "#EECF01", "#01EFFC", "#955CB5"];
// For one that would disappear into the background
const SPARE = "#00FF66";

const STEPS = 308;
const STEPS_A_COLOR = 71;

/**
 * The text-shadow that makes type drip. Each step is --drip long (zine.css):
 * finer than the thinnest stroke of a letter, so that they run together.
 */
export function drip(background: string): string {
  const colors = COLORS.map((color) =>
    color === background.toUpperCase() ? SPARE : color
  );
  return Array.from({ length: STEPS }, (_, n) => {
    const color = Math.min(colors.length - 1, Math.floor(n / STEPS_A_COLOR));
    return `0 calc(${n + 1} * var(--drip)) 0 ${colors[color]}`;
  }).join(",");
}
