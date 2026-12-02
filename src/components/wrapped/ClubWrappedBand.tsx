"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import "./wrapped.css";

// The club page's way into Wrapped: a slim full-width band right under the
// club header, like the old Jams band, wiping through the Riff palette (the
// colors and text color live in .wr-band). EQ bars nod to the soundtrack;
// hover holds it on black.
export default function ClubWrappedBand({
  clubId,
  year,
  style,
}: {
  clubId: string;
  year: number;
  style?: CSSProperties;
}) {
  return (
    <Link
      href={`/clubs/${clubId}/wrapped`}
      className="wr-band"
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 10,
        height: 40,
        borderBottom: "2px solid #000000",
        textDecoration: "none",
        ...style,
      }}
    >
      <span
        aria-hidden="true"
        style={{ display: "flex", alignItems: "flex-end", gap: 2, height: 12 }}
      >
        {[0, 1, 2].map((bar) => (
          <span
            key={bar}
            className="wr-eq"
            style={{ width: 2, height: 12, background: "currentColor" }}
          />
        ))}
      </span>
      <span
        style={{
          fontFamily: "var(--font-dm-serif-text)",
          fontSize: "16px",
          whiteSpace: "nowrap",
        }}
      >
        Your {year} Wrapped is here
      </span>
      <span
        aria-hidden="true"
        style={{
          fontFamily: "var(--font-dm-sans)",
          fontSize: "16px",
        }}
      >
        →
      </span>
    </Link>
  );
}
