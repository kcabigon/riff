"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import MosaicCollage from "./MosaicCollage";
import { getRiffDisplayTitle } from "@/lib/riff-utils";
import { useTapFeedback } from "@/hooks/useTapFeedback";

interface CompletedRiffPiece {
  id: string;
  title: string;
  coverImage?: string | null;
  wordCount: number;
}

interface CompletedRiffCardProps {
  riff: {
    id: string;
    title: string | null;
    volumeNumber?: number | null;
    status: string;
    createdAt: Date;
    deadline?: Date | null;
  };
  pieces: CompletedRiffPiece[];
  /** Off for display only (Club Wrapped): no link, hover or press, and
   * the shadow takes shadowColor */
  interactive?: boolean;
  shadowColor?: string;
}

export default function CompletedRiffCard({
  riff,
  pieces,
  interactive = true,
  shadowColor = "#000000",
}: CompletedRiffCardProps) {
  const [isHovered, setIsHovered] = useState(false);
  const { isPressed, isPending, triggerPending, pointerHandlers } =
    useTapFeedback({ prefetchHref: `/riffs/${riff.id}` });
  const showPressed = isPressed || isPending;
  const router = useRouter();

  const handleClick = () => {
    triggerPending();
    router.push(`/riffs/${riff.id}`);
  };

  const labelStrip = (
    <div
      style={{
        position: "absolute",
        top: "50%",
        left: 0,
        width: "100%",
        transform: "translateY(-50%)",
        backgroundColor: "#000000",
        // Scales with the card's own rendered width (via containerType on
        // cardStyle) instead of the viewport, so the band stays proportional
        // whether the card lands at 2-col, 3-col, or mobile 1-col width.
        // Ratios are tuned so a 320px card (the desktop cap) matches the
        // original fixed 12px/20px padding.
        padding: "clamp(8px, 3.5cqw, 12px) clamp(14px, 6cqw, 20px)",
        zIndex: 1,
        boxSizing: "border-box",
      }}
    >
      <p
        style={{
          fontFamily: "var(--font-dm-serif-text)",
          fontSize: "clamp(16px, 6cqw, 20px)",
          fontWeight: 400,
          color: "#FFFFFF",
          margin: 0,
          textAlign: "center",
        }}
      >
        {getRiffDisplayTitle(riff)}
      </p>
    </div>
  );

  // The still variant drops every interaction so Wrapped's taps pass through
  const handlers = interactive
    ? {
        onClick: handleClick,
        onMouseEnter: () => setIsHovered(true),
        onMouseLeave: () => setIsHovered(false),
        ...pointerHandlers,
      }
    : {};

  const cardStyle = {
    width: "100%",
    maxWidth: "320px",
    flexShrink: 0,
    aspectRatio: "5 / 4",
    border: "2px solid #000000",
    boxShadow: showPressed
      ? isHovered
        ? "4px 4px 0px 0px #01EFFC"
        : "4px 4px 0px 0px #000000"
      : isHovered
        ? "8px 8px 0px 0px #01EFFC"
        : `8px 8px 0px 0px ${shadowColor}`,
    transform: showPressed ? "translate(4px, 4px)" : "translate(0, 0)",
    opacity: isPending ? 0.7 : 1,
    position: "relative" as const,
    cursor: interactive ? "pointer" : "default",
    overflow: "hidden",
    transition:
      "transform 0.08s ease, box-shadow 0.08s ease, opacity 0.12s ease",
    containerType: "inline-size" as const,
  };

  // If no pieces, show a plain placeholder
  if (pieces.length === 0) {
    return (
      <div
        {...handlers}
        className="completed-riff-card"
        style={{ ...cardStyle, backgroundColor: "#E6E6E6" }}
      >
        {labelStrip}
        <style>{`
          @media (max-width: 639px) {
            .completed-riff-card {
              max-width: none !important;
            }
          }
        `}</style>
      </div>
    );
  }

  return (
    <div {...handlers} className="completed-riff-card" style={cardStyle}>
      <MosaicCollage pieces={pieces} />
      {labelStrip}
      <style>{`
        @media (max-width: 639px) {
          .completed-riff-card {
            max-width: none !important;
          }
        }
      `}</style>
    </div>
  );
}
