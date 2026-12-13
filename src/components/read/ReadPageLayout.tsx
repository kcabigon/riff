"use client";

import { useRef, useEffect, useState, useCallback } from "react";
import { formatSubmittedDate } from "@/lib/timeAgo";
import { useRouter } from "next/navigation";
import Avatar from "@/components/shared/Avatar";
import dynamic from "next/dynamic";
import ReadToggle from "./ReadToggle";
import PieceReader, { type CommentData } from "./PieceReader";
import AntennaStoryLayer from "./AntennaStoryLayer";
import ReadingProgress from "./ReadingProgress";
import { useIsMobile } from "@/hooks/useMediaQuery";
import { useThemeColor } from "@/hooks/useThemeColor";
import { useScrollDirection } from "@/hooks/useScrollDirection";
import BackButton from "@/components/BackButton";
import { canGoBackTo } from "@/lib/history-back";
import { CommentAuthor } from "@/types";
import EditPieceDateModal from "@/components/profile/EditPieceDateModal";

// The "Riff in motion" experiment shows on a single piece, so its code is
// only downloaded when that piece renders it, not on every piece page.
const MotionExperienceCTA = dynamic(
  () => import("@/components/read/MotionExperienceCTA")
);

// Pages the Back arrow returns to through browser history when the entry
// behind the piece is one of them: Home, a club, a riff, a profile. Exact
// page shapes only, so invite pages like /clubs/[id]/join don't count.
const BACK_TO_HISTORY_PAGES = [
  /^\/home$/,
  /^\/clubs\/[^/]+$/,
  /^\/riffs\/[^/]+$/,
  /^\/profile\/[^/]+$/,
];

interface ReadPageLayoutProps {
  piece: {
    id: string;
    title: string;
    subtitle: string | null;
    currentContent: string;
    coverImage: string | null;
    wordCount: number;
    readLengthMin: number;
    submittedAt: string | null;
    publishedAt: string | null;
    author: CommentAuthor;
  };
  /** The author of a piece published outside a riff can change its date. */
  canEditDate?: boolean;
  riffId: string | null;
  clubId: string | null;
  clubName?: string | null;
  volumeNumber?: number | null;
  isPublic?: boolean;
  currentUser: CommentAuthor;
  initialComments: CommentData[];
  isAlreadyRead: boolean;
  startInRiffMode?: boolean;
  targetCommentId?: string;
  previousPiece?: { id: string; title: string } | null;
  nextPiece?: { id: string; title: string } | null;
  fromProfileUserId?: string;
  backHref?: string;
  disableCommentCompose?: boolean;
  disableReplies?: boolean;
  disableReadTracking?: boolean;
  showMotion?: boolean;
}

export default function ReadPageLayout({
  piece,
  canEditDate,
  riffId,
  clubId,
  clubName,
  volumeNumber,
  isPublic,
  currentUser,
  initialComments,
  isAlreadyRead,
  startInRiffMode,
  targetCommentId,
  fromProfileUserId,
  backHref,
  disableCommentCompose,
  disableReplies,
  disableReadTracking,
  showMotion,
}: ReadPageLayoutProps) {
  const router = useRouter();
  const endRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [markedRead, setMarkedRead] = useState(isAlreadyRead);
  const [publishedAt, setPublishedAt] = useState(piece.publishedAt);
  const [isEditingDate, setIsEditingDate] = useState(false);
  const displayDate = piece.submittedAt ?? publishedAt;
  const hasCalledReadApi = useRef(false);
  // Always start in read mode — activate riff mode only after the editor is
  // ready so marks are in the DOM before the sidebar mounts (prevents all
  // comment cards stacking at top:0 on notification deep-link nav).
  const [isRiffMode, setIsRiffMode] = useState(false);

  const isMobile = useIsMobile();
  useThemeColor("#FFFFFF");
  const navVisible = useScrollDirection({ threshold: 15 });
  const metadataRef = useRef<HTMLDivElement>(null);
  const [showNavTitle, setShowNavTitle] = useState(false);

  // Show title in nav bar when metadata scrolls out of view (desktop only)
  useEffect(() => {
    if (isMobile) return;
    const el = metadataRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      ([entry]) => setShowNavTitle(!entry.isIntersecting),
      { threshold: 0 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [isMobile]);

  const markAsRead = useCallback(async () => {
    if (disableReadTracking || hasCalledReadApi.current) return;
    setMarkedRead(true);
    try {
      await fetch(`/api/riffs/${riffId}/read`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pieceId: piece.id }),
      });
      hasCalledReadApi.current = true;
    } catch (err) {
      console.error("Error marking piece as read:", err);
    }
  }, [riffId, piece.id, disableReadTracking]);

  useEffect(() => {
    const content = contentRef.current;
    const end = endRef.current;
    if (!content || !end) return;

    if (content.scrollHeight <= window.innerHeight) {
      const timer = setTimeout(markAsRead, 3000);
      return () => clearTimeout(timer);
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) markAsRead();
      },
      { threshold: 0.5 }
    );
    observer.observe(end);
    return () => observer.disconnect();
  }, [markAsRead]);

  const handleEditorReady = useCallback(() => {
    if (startInRiffMode) setIsRiffMode(true);
  }, [startInRiffMode]);

  const readMinutes = Math.max(1, piece.readLengthMin);

  return (
    <div
      ref={contentRef}
      style={{ minHeight: "100vh", backgroundColor: "#FFFFFF" }}
    >
      <ReadingProgress />

      {/* Top bar — full-width on mobile, 720px on desktop (stable width) */}
      <div
        style={{
          position: isMobile ? "fixed" : "sticky",
          top: 0,
          left: 0,
          right: isMobile ? 0 : undefined,
          zIndex: 50,
          width: "100%",
          maxWidth: isMobile ? "100%" : isRiffMode ? "1100px" : "720px",
          margin: isMobile ? undefined : "0 auto",
          backgroundColor: "#FFFFFF",
          transform:
            isMobile && !navVisible ? "translateY(-100%)" : "translateY(0)",
          transition: "transform 200ms ease, max-width 0.3s ease",
          willChange: isMobile ? "transform" : undefined,
        }}
      >
        <div
          style={{
            maxWidth: "720px",
            width: "100%",
            margin: "0 auto",
            padding: "0 24px",
            boxSizing: "border-box",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              padding: "16px 0 8px",
            }}
          >
            <BackButton
              onClick={() => {
                // If the history entry behind this piece is a feed page, go
                // back to it: instant, and the feed keeps its scroll position.
                // Shared links, the editor, previous/next piece, or unknown
                // history keep their usual destination.
                if (canGoBackTo(BACK_TO_HISTORY_PAGES)) {
                  router.back();
                } else if (backHref) {
                  router.push(backHref);
                } else if (fromProfileUserId) {
                  router.push(`/profile/${fromProfileUserId}`);
                } else {
                  router.push(`/riffs/${riffId}`);
                }
              }}
            />

            {/* Nav title + author avatar — appears when metadata scrolls out */}
            {!isMobile && (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  marginLeft: "32px",
                  flex: 1,
                  minWidth: 0,
                  opacity: showNavTitle ? 1 : 0,
                  transition: "opacity 200ms ease",
                  pointerEvents: showNavTitle ? "auto" : "none",
                }}
              >
                <p
                  style={{
                    fontFamily: "var(--font-playfair)",
                    fontSize: "16px",
                    fontWeight: 400,
                    color: "#000000",
                    margin: 0,
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {piece.title}
                </p>
                <div style={{ flexShrink: 0 }}>
                  <Avatar
                    user={{
                      id: piece.author.id,
                      name: piece.author.name,
                      username: piece.author.username,
                      avatarUrl: piece.author.avatarUrl,
                    }}
                    size={24}
                  />
                </div>
              </div>
            )}

            <ReadToggle isRiffMode={isRiffMode} onToggle={setIsRiffMode} />
          </div>
        </div>
      </div>

      {/* Spacer for fixed nav on mobile */}
      {isMobile && <div style={{ height: "60px" }} />}

      <PieceReader
        piece={{ id: piece.id, currentContent: piece.currentContent }}
        riffId={riffId}
        clubId={clubId}
        currentUser={currentUser}
        initialComments={initialComments}
        quoteContext={
          currentUser.id === piece.author.id
            ? {
                pieceId: piece.id,
                pieceTitle: piece.title,
                authorName:
                  piece.author.name || piece.author.username || "Unknown",
                authorAvatarUrl: piece.author.avatarUrl,
                authorId: piece.author.id,
                coverImage: piece.coverImage,
                clubName,
                volumeNumber,
                isPublic: Boolean(isPublic),
                isAuthor: true,
              }
            : undefined
        }
        isRiffMode={isRiffMode}
        targetCommentId={targetCommentId}
        disableCommentCompose={disableCommentCompose}
        disableReplies={disableReplies}
        onEditorReady={handleEditorReady}
        endRef={endRef}
        style={{
          maxWidth: isRiffMode && !isMobile ? "1100px" : "720px",
          margin: "0 auto",
          padding: "32px 24px 96px",
          transition: "max-width 0.3s ease",
          display: "flex",
          gap: "40px",
          alignItems: "flex-start",
          position: "relative",
        }}
        columnStyle={{
          maxWidth: "720px",
          width: "100%",
          flexShrink: 0,
          minWidth: 0,
        }}
        // Metadata section — tracked for nav title visibility
        header={
          <div ref={metadataRef} style={{ width: "100%" }}>
            {/* Title */}
            <h1
              style={{
                fontFamily: "var(--font-playfair)",
                fontSize: "32px",
                fontWeight: "bold",
                color: "#000000",
                margin: 0,
                textAlign: "center",
                lineHeight: 1.2,
              }}
            >
              {piece.title}
            </h1>

            {/* Subtitle */}
            {piece.subtitle && (
              <p
                style={{
                  fontFamily: "var(--font-dm-sans)",
                  fontSize: "16px",
                  fontWeight: 300,
                  color: "#808080",
                  margin: "8px 0 0",
                  textAlign: "center",
                  lineHeight: "1.4",
                }}
              >
                {piece.subtitle}
              </p>
            )}

            {/* Reading metadata */}
            <p
              style={{
                fontFamily: "var(--font-dm-sans)",
                fontSize: "14px",
                color: "#9C9C9C",
                margin: "12px 0 0",
                textAlign: "center",
              }}
            >
              {readMinutes} min read
              {displayDate && (
                <>
                  {" \u2022 "}
                  {canEditDate ? (
                    <button
                      type="button"
                      className="read-date-edit"
                      onClick={() => setIsEditingDate(true)}
                      aria-label={`Change date written, currently ${formatSubmittedDate(displayDate)}`}
                    >
                      {formatSubmittedDate(displayDate)}
                    </button>
                  ) : (
                    formatSubmittedDate(displayDate)
                  )}
                </>
              )}
            </p>
            {canEditDate && (
              <style>{`
                .read-date-edit {
                  font: inherit;
                  color: inherit;
                  background: none;
                  border: none;
                  padding: 0;
                  cursor: pointer;
                  text-decoration: underline dotted;
                  text-underline-offset: 3px;
                }
                .read-date-edit:hover,
                .read-date-edit:focus-visible {
                  color: #000000;
                  text-decoration-style: solid;
                }
                .read-date-edit:focus-visible {
                  outline: 2px solid #00FF66;
                  outline-offset: 2px;
                }
              `}</style>
            )}
            {isEditingDate && (
              <EditPieceDateModal
                pieceId={piece.id}
                pieceTitle={piece.title}
                currentDate={publishedAt}
                onClose={() => setIsEditingDate(false)}
                onSaved={(newIsoDate) => {
                  setPublishedAt(newIsoDate);
                  router.refresh();
                }}
              />
            )}

            {/* Author */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "10px",
                margin: "16px 0 24px",
              }}
            >
              <Avatar
                user={{
                  id: piece.author.id,
                  name: piece.author.name,
                  username: piece.author.username,
                  avatarUrl: piece.author.avatarUrl,
                }}
                size={32}
              />
              <p
                style={{
                  fontFamily: "var(--font-dm-sans)",
                  fontSize: "16px",
                  fontWeight: 300,
                  color: "#000000",
                  margin: 0,
                }}
              >
                {piece.author.name || piece.author.username || "Unknown"}
              </p>
            </div>

            {showMotion && <MotionExperienceCTA />}
          </div>
        }
      />
      <AntennaStoryLayer />
    </div>
  );
}
