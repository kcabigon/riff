"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import MosaicCollage from "./MosaicCollage";
import Badge from "@/components/shared/Badge";
import { getRiffDisplayTitle, getSubmittedPieces } from "@/lib/riff-utils";
import { useTapFeedback } from "@/hooks/useTapFeedback";

interface ReadyToRevealCardProps {
  riff: {
    id: string;
    title: string | null;
    volumeNumber?: number | null;
    status: string;
    participants: Array<{
      user: {
        id: string;
        name: string | null;
        username: string | null;
        avatarUrl: string | null;
      };
    }>;
    pieces: Array<{
      submittedAt: string | Date | null;
      piece: {
        id: string;
        title: string;
        coverImage?: string | null;
        wordCount: number;
        authorId: string;
      };
    }>;
  };
  readCount: number;
  totalPieces: number;
}

export default function ReadyToRevealCard({
  riff,
  readCount,
  totalPieces,
}: ReadyToRevealCardProps) {
  const [isHovered, setIsHovered] = useState(false);
  const { isPressed, isPending, triggerPending, pointerHandlers } =
    useTapFeedback({ prefetchHref: `/riffs/${riff.id}` });
  const showPressed = isPressed || isPending;
  const router = useRouter();

  const handleClick = () => {
    triggerPending();
    router.push(`/riffs/${riff.id}`);
  };

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: "20px",
      }}
    >
      <div
        onClick={handleClick}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        {...pointerHandlers}
        style={{
          position: "relative",
          cursor: "pointer",
          width: "100%",
          aspectRatio: "5 / 4",
          border: "2px solid #000000",
          boxShadow: showPressed
            ? isHovered
              ? "4px 4px 0px 0px #01EFFC"
              : "4px 4px 0px 0px #000000"
            : isHovered
              ? "8px 8px 0px 0px #01EFFC"
              : "8px 8px 0px 0px #000000",
          transform: showPressed ? "translate(4px, 4px)" : "translate(0, 0)",
          opacity: isPending ? 0.7 : 1,
          overflow: "hidden",
          transition:
            "transform 0.08s ease, box-shadow 0.08s ease, opacity 0.12s ease",
        }}
      >
        <MosaicCollage
          pieces={getSubmittedPieces(riff.pieces).map((p) => ({
            id: p.piece.id,
            coverImage: p.piece.coverImage,
          }))}
        />

        {/* Unread badge */}
        {totalPieces - readCount > 0 && (
          <Badge variant="green" style={{ zIndex: 2 }}>
            {totalPieces - readCount} unread
          </Badge>
        )}

        {/* Label strip — vertically centered */}
        <div
          style={{
            position: "absolute",
            top: "50%",
            left: 0,
            width: "100%",
            transform: "translateY(-50%)",
            backgroundColor: "#000000",
            padding: "13px 20px",
            zIndex: 1,
            boxSizing: "border-box",
          }}
        >
          <p
            style={{
              fontFamily: "var(--font-dm-serif-text)",
              fontSize: "20px",
              fontWeight: 400,
              color: "#FFFFFF",
              margin: 0,
              textAlign: "center",
            }}
          >
            {getRiffDisplayTitle(riff)}
          </p>
        </div>
      </div>
    </div>
  );
}
