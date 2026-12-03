// When Wrapped is on and which riffs a year's Wrapped counts. Shared by every
// Wrapped (club and personal) so they always agree on the season.
import { isProduction } from "@/lib/env";
import type { Prisma } from "@prisma/client";

// Wrapped shows from December 1 through January 1 and covers the calendar
// year that's ending. Outside production it's always on, for building it.
// Riff's dates are Pacific time, so the season and the year are too (servers
// run in UTC, where a Dec 31 evening deadline is already January)
const PACIFIC = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Los_Angeles",
  year: "numeric",
  month: "numeric",
  day: "numeric",
});

export function wrappedYearFor(now: Date = new Date()): number | null {
  const parts = PACIFIC.formatToParts(now);
  const year = Number(parts.find((p) => p.type === "year")!.value);
  const month = Number(parts.find((p) => p.type === "month")!.value); // 1–12
  const day = Number(parts.find((p) => p.type === "day")!.value);
  if (month === 12) return year;
  if (month === 1 && day === 1) return year - 1;
  if (!isProduction()) return year;
  return null;
}

// Midnight on January 1 in Pacific time (always PST, UTC−8, in January)
export const pacificNewYear = (year: number) =>
  new Date(Date.UTC(year, 0, 1, 8));

// The riffs a year's Wrapped counts: revealed (or completed), with their
// deadline in that year. One definition, so Home's card and the story can
// never disagree about what counts.
export function wrappedRiffWhere(year: number): Prisma.RiffWhereInput {
  return {
    status: { in: ["REVEALED", "COMPLETED"] },
    deadline: { gte: pacificNewYear(year), lt: pacificNewYear(year + 1) },
  };
}
