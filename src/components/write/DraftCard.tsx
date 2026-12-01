"use client";

import { useState } from "react";
import { formatDateShort } from "@/lib/riff-utils";
import { useTapFeedback } from "@/hooks/useTapFeedback";

interface DraftCardProps {
  piece: {
    id: string;
    title: string;
    preview: string;
    wordCount: number;
    createdAt: string;
    dueDate: string | null;
  };
  onClick: () => void;
  /** Page onClick opens, so it can start loading on hover or touch. */
  prefetchHref?: string;
}

export default function DraftCard({
  piece,
  onClick,
  prefetchHref,
}: DraftCardProps) {
  const [isHovered, setIsHovered] = useState(false);
  const { isPressed, isPending, triggerPending, pointerHandlers } =
    useTapFeedback({ prefetchHref });
  const showPressed = isPressed || isPending;

  return (
    <div
      onClick={() => {
        triggerPending();
        onClick();
      }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      {...pointerHandlers}
      className="draft-card"
      style={{
        display: "flex",
        flexDirection: "column",
        aspectRatio: "4 / 5",
        backgroundColor: "#FFFFFF",
        border: "2px solid #000000",
        boxShadow: showPressed
          ? "4px 4px 0px 0px #000000"
          : isHovered
            ? "8px 8px 0px 0px #000000"
            : "none",
        transform: showPressed ? "translate(4px, 4px)" : "translate(0, 0)",
        opacity: isPending ? 0.7 : 1,
        transition:
          "box-shadow 0.08s ease, transform 0.08s ease, opacity 0.12s ease",
        cursor: "pointer",
        padding: "20px",
        // Query container so the preview's font-size (cqi, below) scales
        // with this card's own rendered width — the same card renders at
        // very different widths across contexts (My Riffs grid, a full-
        // width mobile carousel slide), and a fixed px size that fills one
        // badly underfills or overflows the other. See ProgressCard's
        // blurred-filler card for the same fix and fuller rationale.
        containerType: "inline-size",
      }}
    >
      <h4
        style={{
          fontFamily: "var(--font-dm-serif-text)",
          fontSize: "20px",
          fontWeight: 400,
          color: "#000000",
          margin: "0 0 8px 0",
          lineHeight: 1.3,
          display: "-webkit-box",
          WebkitLineClamp: 2,
          WebkitBoxOrient: "vertical",
          overflow: "hidden",
        }}
      >
        {piece.title || "Untitled"}
      </h4>

      <div
        style={{
          position: "relative",
          flex: 1,
          minHeight: 0,
          overflow: "hidden",
        }}
      >
        <p
          style={{
            fontFamily: "var(--font-dm-sans)",
            // 16px at the ~280px reference card width, scaling with the
            // container's own inline size everywhere else — see the
            // containerType comment above.
            fontSize: "clamp(13px, 5.7cqi, 20px)",
            fontWeight: 300,
            color: "#000000",
            lineHeight: 1.5,
            margin: 0,
          }}
        >
          {piece.preview}
        </p>

        {/* Fades the last (possibly partial) line instead of hard-cropping it */}
        <div
          style={{
            position: "absolute",
            bottom: 0,
            left: 0,
            right: 0,
            height: "28px",
            background: "linear-gradient(rgba(255,255,255,0), #FFFFFF)",
            pointerEvents: "none",
          }}
        />
      </div>

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          marginTop: "12px",
        }}
      >
        <span
          style={{
            fontFamily: "var(--font-dm-sans)",
            fontSize: "12px",
            fontWeight: 300,
            color: piece.dueDate ? "#DC2626" : "#808080",
          }}
        >
          {piece.dueDate
            ? `Due by ${formatDateShort(piece.dueDate)}`
            : `Created on ${formatDateShort(piece.createdAt)}`}
        </span>
        <span
          style={{
            fontFamily: "var(--font-dm-sans)",
            fontSize: "12px",
            fontWeight: 300,
            color: "#808080",
          }}
        >
          {piece.wordCount.toLocaleString()}{" "}
          {piece.wordCount === 1 ? "word" : "words"}
        </span>
      </div>

      <style>{`
        @media (max-width: 639px) {
          .draft-card {
            aspect-ratio: auto !important;
            height: 250px !important;
          }
        }
      `}</style>
    </div>
  );
}
