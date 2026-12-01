"use client";

import Link from "next/link";
import { useState } from "react";

const STRIPE = [
  "#00FF66",
  "#01EFFC",
  "#EECF01",
  "#FF6B35",
  "#C01582",
  "#955CB5",
];

// The way into a club's Wrapped, on the club page and on Home. A black card
// with the palette as a stripe; the shadow goes from green to cyan on hover.
export default function ClubWrappedBanner({
  clubId,
  clubName,
  year,
  showClubName = false,
}: {
  clubId: string;
  clubName: string;
  year: number;
  showClubName?: boolean;
}) {
  const [hovered, setHovered] = useState(false);

  return (
    <Link
      href={`/clubs/${clubId}/wrapped`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 16,
        padding: 24,
        background: "#000000",
        color: "#FFFFFF",
        border: "2px solid #000000",
        boxShadow: `8px 8px 0 0 ${hovered ? "#01EFFC" : "#00FF66"}`,
        textDecoration: "none",
        transition: "box-shadow 150ms ease",
      }}
    >
      <div style={{ minWidth: 0 }}>
        <div
          style={{ display: "flex", gap: 4, marginBottom: 12 }}
          aria-hidden="true"
        >
          {STRIPE.map((color) => (
            <span
              key={color}
              style={{ width: 16, height: 4, background: color }}
            />
          ))}
        </div>
        <h2
          style={{
            fontFamily: "var(--font-dm-serif-text)",
            fontWeight: 400,
            fontSize: "24px",
            lineHeight: 1.2,
            margin: 0,
          }}
        >
          {showClubName ? `${clubName} ${year} Wrapped` : `${year} Wrapped`}
        </h2>
        <p
          style={{
            fontFamily: "var(--font-dm-sans)",
            fontWeight: 300,
            fontSize: "16px",
            lineHeight: 1.4,
            margin: "4px 0 0",
          }}
        >
          The club&apos;s year of riffs, read back to all of you.
        </p>
      </div>
      <span
        aria-hidden="true"
        style={{
          flexShrink: 0,
          width: 48,
          height: 48,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: hovered ? "#01EFFC" : "#00FF66",
          border: "2px solid #FFFFFF",
          transition: "background 150ms ease",
        }}
      >
        <svg width="16" height="16" viewBox="0 0 16 16">
          <path d="M4 2l10 6-10 6z" fill="#000000" />
        </svg>
      </span>
    </Link>
  );
}
