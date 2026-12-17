// Counting what happens in the Annual Review, and remembering a review that
// is waiting to be kept.
//
// STOPGAP: Riff has no usage tracking, and a proper version needs a database
// change. Until then each event is one line in the server's log (see
// /api/annual-review/event): readable, countable by hand, not chartable.
// Events carry no answers and nothing about who the person is.

export const REVIEW_EVENTS = [
  "started",
  "finished",
  "card_saved",
  "kept",
  "arrived_from_share",
] as const;

export type ReviewEvent = (typeof REVIEW_EVENTS)[number];

// Set (to the review's year) when someone asks to keep a review before
// signing in, so Riff can send them back to finish
export const PENDING_KEY = "riff:annual-review:pending";

// The title a kept review is given. Until pieces can be marked as annual
// reviews in the database, the title is how one is recognised.
export const reviewTitle = (year: number) => `My ${year} Annual Review`;
export const isReviewTitle = (title: string | null | undefined) =>
  /^My \d{4} Annual Review$/.test((title ?? "").trim());

export function track(event: ReviewEvent, year: number): void {
  try {
    void fetch("/api/annual-review/event", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event, year }),
      // Still sent if the page is being left
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Counting never gets in the writer's way
  }
}
