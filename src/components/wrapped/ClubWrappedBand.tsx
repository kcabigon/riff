"use client";

import Link from "next/link";
import { useState, type CSSProperties } from "react";
import "./wrapped.css";

// The club page's way into Wrapped: a slim full-width green band right under
// the club header, like the old Jams band. EQ bars nod to the soundtrack;
// hover flips it to black.
export default function ClubWrappedBand({
  clubId,
  year,
  style,
}: {
  clubId: string;
  year: number;
  style?: CSSProperties;
}) {
  const [hovered, setHovered] = useState(false);
  const ink = hovered ? "#00FF66" : "#000000";

  return (
    <Link
      href={`/clubs/${clubId}/wrapped`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 10,
        height: 40,
        background: hovered ? "#000000" : "#00FF66",
        borderBottom: "2px solid #000000",
        textDecoration: "none",
        transition: "background 150ms ease",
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
            style={{ width: 2, height: 12, background: ink }}
          />
        ))}
      </span>
      <span
        style={{
          fontFamily: "var(--font-dm-serif-text)",
          fontSize: "16px",
          color: ink,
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
          color: ink,
        }}
      >
        →
      </span>
    </Link>
  );
}
