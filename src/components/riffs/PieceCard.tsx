"use client";

import { useState } from "react";
import Image from "next/image";
import Avatar from "@/components/shared/Avatar";
import Badge from "@/components/shared/Badge";
import { useTapFeedback } from "@/hooks/useTapFeedback";

interface PieceCardProps {
  piece: {
    id: string;
    title: string;
    coverImage?: string | null;
    wordCount?: number;
    commentCount?: number;
    reactionCount?: number;
    author?: {
      id: string;
      name: string | null;
      avatarUrl: string | null;
    };
  };
  isRead: boolean;
  hasNewComments?: boolean;
  isOwnPiece?: boolean;
  label?: string;
  onClick?: () => void;
  /** Page onClick opens, so it can start loading on hover. */
  prefetchHref?: string;
  /** Smaller title, avatar and padding for cards shown below their usual
   * width (Club Wrapped's library and top pieces). Default is unchanged. */
  size?: "default" | "medium" | "small";
}

const SIZES = {
  default: { title: 20, avatar: 32, padding: 24, bottom: 16 },
  medium: { title: 16, avatar: 24, padding: 16, bottom: 12 },
  small: { title: 12, avatar: 24, padding: 8, bottom: 6 },
} as const;

// Placeholder colors for pieces without images. Intentional pastel rotation.
/* eslint-disable riff/no-non-palette-colors */
const PLACEHOLDER_COLORS = [
  "#E8E0D5",
  "#D5E0E8",
  "#E0E8D5",
  "#E8D5E0",
  "#D5E8E0",
  "#E0D5E8",
];
/* eslint-enable riff/no-non-palette-colors */

export default function PieceCard({
  piece,
  isRead,
  hasNewComments = false,
  isOwnPiece = false,
  label,
  onClick,
  prefetchHref,
  size = "default",
}: PieceCardProps) {
  const scale = SIZES[size];
  const commentCount = piece.commentCount ?? 0;
  const reactionCount = piece.reactionCount ?? 0;
  const [isHovered, setIsHovered] = useState(false);
  const { isPressed, isPending, triggerPending, pointerHandlers } =
    useTapFeedback({ prefetchHref: onClick ? prefetchHref : undefined });
  const isInteractive = Boolean(onClick);
  const showPressed = isInteractive && (isPressed || isPending);

  const imageUrl = piece.coverImage;
  const placeholderColor =
    PLACEHOLDER_COLORS[piece.id.charCodeAt(0) % PLACEHOLDER_COLORS.length];

  return (
    <div
      onClick={
        onClick
          ? () => {
              triggerPending();
              onClick();
            }
          : undefined
      }
      onMouseEnter={isInteractive ? () => setIsHovered(true) : undefined}
      onMouseLeave={isInteractive ? () => setIsHovered(false) : undefined}
      {...(isInteractive ? pointerHandlers : {})}
      style={{
        position: "relative",
        border: "1px solid #000000",
        cursor: isInteractive ? "pointer" : "default",
        overflow: "hidden",
        aspectRatio: "4 / 5",
        boxShadow: showPressed
          ? "4px 4px 0px 0px #000000"
          : isInteractive && isHovered
            ? "8px 8px 0px 0px #000000"
            : "none",
        transform: showPressed ? "translate(4px, 4px)" : "translate(0, 0)",
        opacity: isInteractive && isPending ? 0.7 : 1,
        transition:
          "box-shadow 0.08s ease, transform 0.08s ease, opacity 0.12s ease",
        backgroundColor: imageUrl ? undefined : placeholderColor,
      }}
    >
      {/* Cover image — next/image gives automatic resizing/caching and lazy
          loads by default, so cards outside the viewport (e.g. further down
          a long Past Riffs list) don't fetch until scrolled near. */}
      {imageUrl && (
        <Image
          src={imageUrl}
          alt=""
          fill
          sizes="(max-width: 767px) 90vw, 280px"
          style={{ objectFit: "cover" }}
        />
      )}

      {/* Dark overlay */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          backgroundColor: "rgba(0, 0, 0, 0.5)",
        }}
      />

      {/* Own piece — comment count top-right */}
      {isOwnPiece && commentCount + reactionCount > 0 && (
        <Badge variant="yellow" style={{ zIndex: 2 }}>
          {[
            commentCount > 0 &&
              `${commentCount} ${commentCount === 1 ? "comment" : "comments"}`,
            reactionCount > 0 &&
              `${reactionCount} ${reactionCount === 1 ? "reaction" : "reactions"}`,
          ]
            .filter(Boolean)
            .join(" · ")}
        </Badge>
      )}

      {/* Top-right badge — UNREAD for unread others' pieces, NEW COMMENTS for new activity */}
      {!isOwnPiece && !isRead && (
        <Badge variant="green" style={{ zIndex: 2 }}>
          Unread
        </Badge>
      )}
      {!isOwnPiece && isRead && hasNewComments && (
        <Badge variant="cyan" style={{ zIndex: 2 }}>
          New Comments
        </Badge>
      )}

      {/* Title — vertically centered */}
      <div
        style={{
          position: "absolute",
          top: 0,
          right: 0,
          bottom: 0,
          left: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: `${scale.padding}px`,
          zIndex: 1,
        }}
      >
        <h4
          style={{
            fontFamily: "var(--font-dm-serif-text)",
            fontSize: `${scale.title}px`,
            fontWeight: 400,
            color: "#FFFFFF",
            margin: 0,
            textAlign: "center",
            lineHeight: 1.3,
          }}
        >
          {piece.title}
        </h4>
      </div>

      {/* Optional label — sits above the avatar when one is shown, otherwise flush at the bottom */}
      {label && (
        <div
          style={{
            position: "absolute",
            bottom: piece.author ? "56px" : "16px",
            left: 0,
            right: 0,
            display: "flex",
            justifyContent: "center",
            zIndex: 2,
          }}
        >
          <p
            style={{
              fontFamily: "var(--font-dm-sans)",
              fontSize: "12px",
              fontWeight: 300,
              color: "rgba(255, 255, 255, 0.7)",
              margin: 0,
            }}
          >
            {label}
          </p>
        </div>
      )}

      {/* Author avatar — bottom center, only when author is provided */}
      {piece.author && (
        <div
          style={{
            position: "absolute",
            bottom: `${scale.bottom}px`,
            left: 0,
            right: 0,
            display: "flex",
            justifyContent: "center",
            zIndex: 2,
          }}
        >
          <Avatar
            user={{
              id: piece.author.id,
              name: piece.author.name,
              username: null,
              avatarUrl: piece.author.avatarUrl,
            }}
            size={scale.avatar}
            borderColor="#FFFFFF"
          />
        </div>
      )}
    </div>
  );
}
