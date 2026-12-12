import type { Metadata } from "next";
import { headers } from "next/headers";
import AnnualReview from "@/components/annual-review/AnnualReview";

const TITLE = "Your year, in your own words";
const DESCRIPTION =
  "A guided annual review you write yourself. Eight short chapters, an essay to keep and a card to share.";

// Its own card when the link is sent in a message, not Riff's general one.
// The picture is addressed from wherever the page is being served, so the
// card also works on a preview link.
export async function generateMetadata(): Promise<Metadata> {
  const host = (await headers()).get("host");
  const image = { url: "/og-annual-review.png", width: 1200, height: 630 };
  return {
    ...(host && {
      metadataBase: new URL(
        `${host.startsWith("localhost") ? "http" : "https"}://${host}`
      ),
    }),
    title: "Annual Review",
    description: DESCRIPTION,
    openGraph: {
      title: TITLE,
      description: DESCRIPTION,
      siteName: "Riff · Annual Review",
      images: [image],
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: TITLE,
      description: DESCRIPTION,
      images: [image.url],
    },
  };
}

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
