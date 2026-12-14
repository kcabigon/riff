"use client";

import { useRouter } from "next/navigation";
import PieceCard from "@/components/riffs/PieceCard";
import PublicShareIndicator from "@/components/riffs/PublicShareIndicator";
import ThreeDotButton from "@/components/shared/ThreeDotButton";
import type { DropdownItem } from "@/components/shared/Dropdown";
import { formatSubmittedDate } from "@/lib/timeAgo";
// integration: antenna
import { AntennaMark, useCreateAntenna } from "@/integrations/antenna";

export interface Piece {
  id: string;
  title: string | null;
  coverImage: string | null;
  isRevealed: boolean;
  viewerHasAccess: boolean;
  isPublic: boolean;
  publicShareId: string | null;
  displayDate: string | null;
  // integration: antenna (enough photos for its words; own profile only)
  canCreateAntenna: boolean;
}

function LockIcon({ style }: { style?: React.CSSProperties }) {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="white"
      xmlns="http://www.w3.org/2000/svg"
      style={style}
    >
      <path d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z" />
    </svg>
  );
}

function LockOverlay() {
  return (
    <div
      style={{
        position: "absolute",
        top: "12px",
        left: 0,
        right: 0,
        display: "flex",
        justifyContent: "center",
        zIndex: 4,
        pointerEvents: "none",
      }}
    >
      <LockIcon />
    </div>
  );
}

export default function PiecesGrid({
  pieces,
  isOwnProfile,
  profileUserId,
  onDelete,
  onShare,
  onHide,
}: {
  pieces: Piece[];
  isOwnProfile: boolean;
  profileUserId: string;
  onDelete: (id: string, title: string | null) => void;
  onShare: (pieceId: string) => void;
  onHide: (pieceId: string) => void;
}) {
  const router = useRouter();
  // integration: antenna
  const antenna = useCreateAntenna();

  const menuItems = (piece: Piece): DropdownItem[] => [
    ...(piece.isRevealed
      ? [
          {
            type: "action" as const,
            label: "Share",
            onClick: () => onShare(piece.id),
          },
        ]
      : []),
    {
      type: "action",
      label: "Edit",
      onClick: () => router.push(`/write/${piece.id}`),
    },
    {
      type: "action",
      label: "Hide",
      onClick: () => onHide(piece.id),
    },
    // integration: antenna (finished pieces with enough photos)
    ...(antenna.enabled && piece.canCreateAntenna
      ? [
          {
            type: "action" as const,
            label: "Antenna",
            trailingIcon: <AntennaMark />,
            onClick: () => antenna.createAntenna(piece.id),
          },
        ]
      : []),
    { type: "divider" },
    {
      type: "action",
      label: "Delete",
      color: "#DC2626",
      onClick: () => onDelete(piece.id, piece.title),
    },
  ];

  return (
    <div style={{ padding: "24px 0" }}>
      {/* integration: antenna */}
      {antenna.toast}
      <style>{`
        .pieces-grid {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 24px;
          padding: 0 24px;
        }
        @media (max-width: 1023px) {
          .pieces-grid { grid-template-columns: repeat(2, 1fr); }
        }
        @media (max-width: 639px) {
          .pieces-grid { grid-template-columns: 1fr; padding: 0 24px; }
        }
      `}</style>
      <div className="pieces-grid">
        {pieces.map((piece) => {
          const isLocked = !piece.isRevealed && !piece.isPublic;
          const href = !piece.isRevealed
            ? isOwnProfile
              ? `/write/${piece.id}`
              : piece.isPublic
                ? `/p/${piece.id}`
                : undefined
            : isOwnProfile || piece.viewerHasAccess
              ? `/read/${piece.id}?from=profile&userId=${profileUserId}`
              : piece.isPublic
                ? `/p/${piece.id}`
                : undefined;
          const handleClick = href ? () => router.push(href) : undefined;

          return (
            <div key={piece.id} style={{ position: "relative" }}>
              {isOwnProfile && (
                <div
                  style={{
                    position: "absolute",
                    top: "8px",
                    right: "8px",
                    zIndex: 3,
                  }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <ThreeDotButton
                    variant="dark"
                    items={menuItems(piece)}
                    align="right"
                  />
                </div>
              )}
              {piece.isPublic && isOwnProfile && (
                <PublicShareIndicator pieceId={piece.id} />
              )}
              {isLocked && <LockOverlay />}
              <PieceCard
                piece={{
                  id: piece.id,
                  title: piece.title || "Untitled",
                  coverImage: piece.coverImage,
                }}
                isRead={true}
                label={
                  piece.displayDate
                    ? formatSubmittedDate(piece.displayDate)
                    : undefined
                }
                onClick={handleClick}
                prefetchHref={href}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
