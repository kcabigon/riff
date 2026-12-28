"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PENDING_KEY } from "./tracking";

/**
 * Shown on Riff's home to someone who wrote an annual review before signing
 * in and asked to keep it: one tap takes them back to finish the save. The
 * review itself is still in their browser.
 */
export default function AnnualReviewReminder() {
  const [year, setYear] = useState<string | null>(null);
  useEffect(() => {
    try {
      setYear(window.localStorage.getItem(PENDING_KEY));
    } catch {
      // No storage, no reminder
    }
  }, []);
  if (!year) return null;
  return (
    <Link
      href="/annual-review?keep=1"
      style={{
        display: "block",
        maxWidth: "680px",
        margin: "32px auto 0",
        padding: "16px 24px",
        border: "2px solid #000000",
        boxShadow: "8px 8px 0 0 #00FF66",
        background: "#FFFFFF",
        color: "#000000",
        textDecoration: "none",
        fontFamily: "var(--font-dm-sans)",
        fontSize: "16px",
      }}
    >
      <strong>Your {year} annual review is waiting.</strong> Tap to save it to
      your Riff.
    </Link>
  );
}
