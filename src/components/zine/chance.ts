// Chance for the covers that look thrown together. It all comes from saved
// numbers, so a cover prints the way it looks on screen.

export type Random = () => number;

/** The same run of numbers from 0 to 1 every time for a seed. */
export function randomFrom(seed: number): Random {
  let state = (seed + 1) * 0x9e3779b1;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const between = (random: Random, from: number, to: number) =>
  from + (to - from) * random();

export function shuffled<T>(list: T[], random: Random): T[] {
  const left = [...list];
  return list.map(() => left.splice(Math.floor(random() * left.length), 1)[0]);
}

/** A rectangle with uneven edges, as a clip-path; `depth` is in percent. */
export function torn(random: Random, steps: number, depth: number) {
  const along = Array.from({ length: steps }, (_, n) => (n / steps) * 100);
  const bite = () => random() * depth;
  const points = [
    ...along.map((at) => [at, bite()]),
    ...along.map((at) => [100 - bite(), at]),
    ...along.map((at) => [100 - at, 100 - bite()]),
    ...along.map((at) => [bite(), 100 - at]),
  ];
  return `polygon(${points.map(([x, y]) => `${x.toFixed(1)}% ${y.toFixed(1)}%`).join(",")})`;
}
