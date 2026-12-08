import type { Metadata } from "next";
import AnnualReview from "@/components/annual-review/AnnualReview";

export const metadata: Metadata = {
  title: "Annual Review",
  description:
    "Your year, in your own words. A guided annual review you write yourself, with a card to share.",
};

// PROTOTYPE. Open to anyone, signed in or not: the review is written in the
// browser and only becomes a Riff piece if its writer chooses to keep it.
export default function AnnualReviewPage() {
  // The year being reviewed: this one, or last year for anyone doing it in
  // January. Worked out here so the server and the browser agree.
  const now = new Date(
    new Date().toLocaleString("en-US", { timeZone: "America/Los_Angeles" })
  );
  const year = now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
  return <AnnualReview year={year} />;
}
