"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import "./wrapped.css";

// The club page's way into Wrapped: a slim full-width band right under the
// club header, like the old Jams band, wiping through the Riff palette (the
// colors and text color live in .wr-band), with the craft reaction twinkling
// in the middle. Hover holds it on black.
const TEXT: CSSProperties = {
  fontFamily: "var(--font-dm-serif-text)",
  fontSize: "16px",
  whiteSpace: "nowrap",
};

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
        gap: 8,
        height: 40,
        borderBottom: "2px solid #000000",
        textDecoration: "none",
        ...style,
      }}
    >
      <span style={TEXT}>{year} Club Wrapped</span>
      {/* The craft reaction (✨✍️), twinkling on a loop */}
      <span aria-hidden="true" className="wr-twinkle">
        <span className="wr-twinkle-sparkle">✨</span>
        <span className="wr-twinkle-hand">✍️</span>
      </span>
      <span style={TEXT}>Check it out</span>
    </Link>
  );
}
