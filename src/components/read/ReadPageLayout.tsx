"use client";

import type { Mention } from "@/lib/comment-mentions";

import { useRef, useEffect, useState, useCallback, useMemo } from "react";
import { formatSubmittedDate } from "@/lib/timeAgo";
import { useRouter } from "next/navigation";
import Avatar from "@/components/shared/Avatar";
import dynamic from "next/dynamic";
import ReadToggle from "./ReadToggle";
import ReadOnlyEditor, {
  buildAuthorColorMap,
  AUTHOR_COLORS,
} from "./ReadOnlyEditor";
import CommentSidebar from "./CommentSidebar";
import CommentModal from "./CommentModal";
import CommentComposeModal from "./CommentComposeModal";
import ReadingProgress from "./ReadingProgress";
import { useIsMobile } from "@/hooks/useMediaQuery";
import { useThemeColor } from "@/hooks/useThemeColor";
import { useScrollDirection } from "@/hooks/useScrollDirection";
import BackButton from "@/components/BackButton";
import { canGoBackTo } from "@/lib/history-back";
import { CommentAuthor } from "@/types";
import { ReplyData } from "./ReplyThread";
import { useCommentReactions } from "@/hooks/useCommentReactions";
import {
  groupReactions,
  passageKey,
  reactionKey,
  stickerItems,
} from "@/lib/reactions";
import "./reactions.css";

// The "Riff in motion" experiment shows on a single piece, so its code is
// only downloaded when that piece renders it, not on every piece page.
const MotionExperienceCTA = dynamic(
  () => import("@/components/read/MotionExperienceCTA")
);

interface CommentData {
  id: string;
  content: string;
  mentions?: Mention[];
  selectionStart: number | null;
  selectionEnd: number | null;
  selectedText: string;
  authorId: string;
  createdAt: string;
  updatedAt: string;
  author: CommentAuthor;
  replies: ReplyData[];
}

interface PendingSelection {
  text: string;
  start: number;
  end: number;
  rect: DOMRect;
}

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
  riffId: string | null;
  clubId: string | null;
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
  riffId,
  clubId,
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
  const contentColumnRef = useRef<HTMLDivElement>(null);
  const [markedRead, setMarkedRead] = useState(isAlreadyRead);
  const hasCalledReadApi = useRef(false);
  const hasNavigatedToComment = useRef(false);
  // Always start in read mode — activate riff mode only after the editor is
  // ready so marks are in the DOM before the sidebar mounts (prevents all
  // comment cards stacking at top:0 on notification deep-link nav).
  const [isRiffMode, setIsRiffMode] = useState(false);
  const [comments, setComments] = useState<CommentData[]>(initialComments);
  const [activeHighlightIds, setActiveHighlightIds] = useState<string[]>([]);
  const [pendingSelection, setPendingSelection] =
    useState<PendingSelection | null>(null);

  // Every reaction on the same passage shows as one group, led by the
  // earliest. Highlights, stickers, cards and active state use the lead's id.
  const {
    visible: visibleComments,
    groups: reactionGroups,
    leadOf,
  } = useMemo(() => groupReactions(comments), [comments]);
  const reactionStickers = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(reactionGroups).map(([leadId, members]) => [
          leadId,
          stickerItems(members),
        ])
      ),
    [reactionGroups]
  );
  // The reaction you just added from the comment box, so its sticker plays
  // that emotion as it lands. Found by passage, since the group's lead id
  // changes when a new reaction's temporary id is replaced by its saved one.
  const [celebration, setCelebration] = useState<{
    passage: string;
    key: string;
    at: number;
  } | null>(null);
  const celebrate = useMemo(() => {
    if (!celebration) return null;
    const leadId = Object.keys(reactionGroups).find((id) => {
      const lead = reactionGroups[id][0];
      return (
        passageKey(
          lead.selectionStart,
          lead.selectedText,
          lead.selectionEnd
        ) === celebration.passage
      );
    });
    return leadId
      ? { id: leadId, key: celebration.key, at: celebration.at }
      : null;
  }, [celebration, reactionGroups]);
  const shownActiveIds = useMemo(
    () => [...new Set(activeHighlightIds.map((id) => leadOf[id] ?? id))],
    [activeHighlightIds, leadOf]
  );

  const isMobile = useIsMobile();
  const keyboardTriggerRef = useRef<HTMLInputElement>(null);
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

  const handleNewComment = useCallback(
    (comment: Omit<CommentData, "replies"> & { replies?: ReplyData[] }) => {
      const full: CommentData = { ...comment, replies: comment.replies ?? [] };
      setComments((prev) => {
        const updated = [...prev, full];
        return updated.sort(
          (a, b) => (a.selectionStart ?? 0) - (b.selectionStart ?? 0)
        );
      });
      setActiveHighlightIds([full.id]);
      setPendingSelection(null);
    },
    []
  );

  const handleEditorReady = useCallback(() => {
    if (startInRiffMode) setIsRiffMode(true);
  }, [startInRiffMode]);

  // A reply is rendered within its parent comment card, while the highlighted
  // text lives on that parent. Resolve either notification type to the parent
  // and scroll there once the editor has rendered its comment marks.
  const linkedThreadId = targetCommentId
    ? comments.find(
        (comment) =>
          comment.id === targetCommentId ||
          comment.replies.some((reply) => reply.id === targetCommentId)
      )?.id
    : undefined;
  // A reaction that joined someone else's renders on the group's lead
  const shownThreadId = linkedThreadId
    ? (leadOf[linkedThreadId] ?? linkedThreadId)
    : undefined;

  useEffect(() => {
    if (!shownThreadId || !isRiffMode || hasNavigatedToComment.current) return;
    hasNavigatedToComment.current = true;
    setActiveHighlightIds([shownThreadId]);
    const timer = window.setTimeout(() => {
      // Text comments use a mark, image comments use the image itself, and
      // comments whose source text has changed live in the sidebar. Each
      // selector leads to the same parent comment.
      document
        .querySelector(
          [
            `mark[data-comment-id="${shownThreadId}"]`,
            `img[data-comment-id="${shownThreadId}"]`,
            `img[data-comment-ids~="${shownThreadId}"]`,
            `[data-sidebar-comment-id="${shownThreadId}"]`,
          ].join(", ")
        )
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 150);

    return () => window.clearTimeout(timer);
  }, [isRiffMode, shownThreadId]);

  const handleClearHighlight = useCallback(() => setActiveHighlightIds([]), []);

  // Reacted passages whose sticker made it onto the page. Only those leave
  // their reaction row out of the margin; one without a sticker (text that
  // can't be found anymore, say) keeps its row so it's still seen.
  const [stickeredIds, setStickeredIds] = useState<string[]>([]);
  const handleStickersDrawn = useCallback((ids: string[]) => {
    setStickeredIds((prev) =>
      prev.length === ids.length && prev.every((id, i) => id === ids[i])
        ? prev
        : ids
    );
  }, []);

  const handleDeleteComment = useCallback((commentId: string) => {
    setComments((prev) => prev.filter((c) => c.id !== commentId));
    setActiveHighlightIds((prev) => prev.filter((id) => id !== commentId));
  }, []);

  const { react, unreact } = useCommentReactions({
    currentUser,
    pieceId: piece.id,
    riffId,
    clubId,
    setComments,
    setActiveHighlightIds,
  });

  // A reaction tapped in the comment box, on the passage just selected
  const reactToSelection = useCallback(
    (emoji: string) => {
      if (!pendingSelection) return;
      // Already yours on this passage: don't save a second one
      const passage = passageKey(
        pendingSelection.start,
        pendingSelection.text,
        pendingSelection.end
      );
      const alreadyMine = comments.some(
        (c) =>
          c.authorId === currentUser.id &&
          c.content.trim() === emoji &&
          passageKey(c.selectionStart, c.selectedText ?? "", c.selectionEnd) ===
            passage
      );
      if (!alreadyMine) {
        react(
          {
            selectionStart: pendingSelection.start,
            selectionEnd: pendingSelection.end,
            selectedText: pendingSelection.text,
          },
          emoji
        );
      }
      const key = reactionKey(emoji);
      if (key) {
        setCelebration({
          passage,
          key,
          at: Date.now(),
        });
      }
    },
    [pendingSelection, react, comments, currentUser.id]
  );

  const handleUnreact = useCallback(
    (removeIds: string[], remainingIds: string[]) => {
      unreact(
        comments.filter((c) => removeIds.includes(c.id)),
        remainingIds
      );
    },
    [comments, unreact]
  );

  const handleUpdateComment = useCallback(
    async (commentId: string, newContent: string, mentions: Mention[]) => {
      const res = await fetch(`/api/comments/${commentId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: newContent, mentions }),
      });
      if (!res.ok) return;
      const { comment }: { comment: CommentData } = await res.json();
      setComments((prev) =>
        prev.map((c) =>
          c.id === commentId
            ? {
                ...c,
                content: comment.content,
                mentions: comment.mentions,
                updatedAt: comment.updatedAt,
              }
            : c
        )
      );
    },
    []
  );

  const handleReplyAdded = useCallback(
    (commentId: string, reply: ReplyData) => {
      setComments((prev) =>
        prev.map((c) =>
          c.id === commentId ? { ...c, replies: [...c.replies, reply] } : c
        )
      );
    },
    []
  );

  const handleReplyUpdated = useCallback(
    (
      commentId: string,
      replyId: string,
      newContent: string,
      mentions: Mention[]
    ) => {
      setComments((prev) =>
        prev.map((c) =>
          c.id === commentId
            ? {
                ...c,
                replies: c.replies.map((r) =>
                  r.id === replyId
                    ? {
                        ...r,
                        content: newContent,
                        mentions,
                        updatedAt: new Date().toISOString(),
                      }
                    : r
                ),
              }
            : c
        )
      );
    },
    []
  );

  const handleReplyDeleted = useCallback(
    (commentId: string, replyId: string) => {
      setComments((prev) =>
        prev.map((c) =>
          c.id === commentId
            ? { ...c, replies: c.replies.filter((r) => r.id !== replyId) }
            : c
        )
      );
    },
    []
  );

  // Click sidebar comment → scroll to highlight in content (single activation)
  const handleSidebarCommentClick = useCallback((commentId: string) => {
    setActiveHighlightIds([commentId]);

    setTimeout(() => {
      const mark = document.querySelector(
        `mark[data-comment-id="${commentId}"]`
      );
      if (mark) {
        mark.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }, 50);
  }, []);

  // Click highlight in content → activate all comments at that point.
  // Scrolls to the topmost mark in the group.
  const handleHighlightClick = useCallback((commentIds: string[]) => {
    setActiveHighlightIds(commentIds);

    // After positions recalculate, scroll the first (topmost) highlight into view
    setTimeout(() => {
      const mark = document.querySelector(
        `mark[data-comment-id="${commentIds[0]}"]`
      );
      if (mark) {
        mark.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }, 150);
  }, []);

  // Handle image comment
  const handleImageComment = useCallback(
    (rect: DOMRect, start: number, end: number) => {
      setPendingSelection({
        text: "[Image]",
        start,
        end,
        rect,
      });
    },
    []
  );

  const readMinutes = Math.max(1, piece.readLengthMin);

  const authorColorMap = useMemo(
    () => buildAuthorColorMap(visibleComments),
    [visibleComments]
  );

  const currentUserColor =
    authorColorMap[currentUser.id] ??
    AUTHOR_COLORS[Object.keys(authorColorMap).length % AUTHOR_COLORS.length];

  const activeComments = useMemo(
    () =>
      shownActiveIds
        .map((id) => visibleComments.find((c) => c.id === id))
        .filter((c): c is CommentData => c !== undefined),
    [shownActiveIds, visibleComments]
  );

  return (
    <div
      ref={contentRef}
      style={{ minHeight: "100vh", backgroundColor: "#FFFFFF" }}
    >
      <ReadingProgress />

      {/* Hidden input — focused synchronously on selection to open the iOS keyboard before the compose modal mounts */}
      {isMobile && (
        <input
          ref={keyboardTriggerRef}
          type="text"
          aria-hidden="true"
          tabIndex={-1}
          style={{
            position: "fixed",
            top: -100,
            left: 0,
            width: 1,
            height: 1,
            opacity: 0,
            pointerEvents: "none",
            fontSize: "16px",
          }}
        />
      )}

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

      {/* Content area */}
      <div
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
      >
        {/* Main content column */}
        <div
          ref={contentColumnRef}
          style={{
            maxWidth: "720px",
            width: "100%",
            flexShrink: 0,
            minWidth: 0,
          }}
        >
          {/* Metadata section — tracked for nav title visibility */}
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
              {(piece.submittedAt || piece.publishedAt) && (
                <>
                  {" \u2022 "}
                  {formatSubmittedDate(
                    (piece.submittedAt ?? piece.publishedAt) as string
                  )}
                </>
              )}
            </p>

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

          {/* Content — Tiptap read-only */}
          <ReadOnlyEditor
            content={piece.currentContent}
            comments={isRiffMode ? visibleComments : []}
            isRiffMode={isRiffMode}
            activeHighlightIds={shownActiveIds}
            pendingSelection={pendingSelection}
            currentUserId={currentUser.id}
            onSelection={(sel) => {
              if (disableCommentCompose) return;
              // Focus hidden input synchronously within the touchend gesture
              // so iOS opens the keyboard before the compose modal mounts
              if (isMobile) keyboardTriggerRef.current?.focus();
              setPendingSelection(sel);
            }}
            onHighlightClick={handleHighlightClick}
            onClearHighlight={handleClearHighlight}
            onImageComment={isMobile ? undefined : handleImageComment}
            onEditorReady={handleEditorReady}
            reactionStickers={reactionStickers}
            animateStickersOnSelect={!isMobile}
            celebrate={celebrate}
            onStickersDrawn={handleStickersDrawn}
          />

          {/* End sentinel for read tracking */}
          <div ref={endRef} style={{ height: "1px" }} />
        </div>

        {/* Sidebar — desktop riff mode only */}
        {isRiffMode && !isMobile && (
          <CommentSidebar
            initialExpandedId={shownThreadId}
            comments={visibleComments}
            activeHighlightIds={shownActiveIds}
            currentUserId={currentUser.id}
            currentUser={currentUser}
            pieceId={piece.id}
            riffId={riffId}
            clubId={clubId}
            onDelete={handleDeleteComment}
            onUpdate={handleUpdateComment}
            onReplyAdded={handleReplyAdded}
            onReplyUpdated={handleReplyUpdated}
            onReplyDeleted={handleReplyDeleted}
            disableReplies={disableReplies}
            onCommentClick={handleSidebarCommentClick}
            contentColumnRef={contentColumnRef}
            pendingSelection={pendingSelection}
            reactionGroups={reactionGroups}
            stickeredIds={stickeredIds}
            onReact={react}
            onUnreact={handleUnreact}
            pendingCommentProps={
              pendingSelection
                ? {
                    selection: pendingSelection,
                    currentUser,
                    pieceId: piece.id,
                    riffId,
                    clubId,
                    onSubmit: handleNewComment,
                    onReact: reactToSelection,
                    onClose: () => setPendingSelection(null),
                  }
                : null
            }
          />
        )}
      </div>

      {/* Mobile: compose modal for new comments */}
      {isMobile && pendingSelection && (
        <CommentComposeModal
          selection={pendingSelection}
          currentUser={currentUser}
          pieceId={piece.id}
          riffId={riffId}
          clubId={clubId}
          quoteColor={currentUserColor}
          onSubmit={handleNewComment}
          onReact={reactToSelection}
          onClose={() => setPendingSelection(null)}
        />
      )}

      {/* Mobile: centered modal for viewing comments */}
      {isMobile && (
        <CommentModal
          comments={activeComments}
          currentUserId={currentUser.id}
          currentUser={currentUser}
          pieceId={piece.id}
          riffId={riffId}
          clubId={clubId}
          authorColorMap={authorColorMap}
          onClose={() => setActiveHighlightIds([])}
          onDelete={handleDeleteComment}
          onUpdate={handleUpdateComment}
          onReplyAdded={handleReplyAdded}
          onReplyUpdated={handleReplyUpdated}
          onReplyDeleted={handleReplyDeleted}
          reactionGroups={reactionGroups}
          onReact={react}
          onUnreact={handleUnreact}
        />
      )}
    </div>
  );
}
