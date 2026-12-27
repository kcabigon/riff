"use client";

import {
  useRef,
  useEffect,
  useState,
  useCallback,
  useMemo,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import type { Mention } from "@/lib/comment-mentions";
import type { QuoteCardContext } from "./QuoteCardModal";
import ReadOnlyEditor, {
  buildAuthorColorMap,
  AUTHOR_COLORS,
} from "./ReadOnlyEditor";
import CommentSidebar from "./CommentSidebar";
import CommentModal from "./CommentModal";
import CommentComposeModal from "./CommentComposeModal";
import { useIsMobile } from "@/hooks/useMediaQuery";
import { CommentAuthor } from "@/types";
import { ReplyData } from "./ReplyThread";
import { useCommentReactions } from "@/hooks/useCommentReactions";
import {
  groupReactions,
  passageKey,
  reactionKey,
  stickerItems,
  type StickerItem,
} from "@/lib/reactions";
import "./reactions.css";

export interface CommentData {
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

// What the writing's surface is given to show and report: the highlights to
// draw, and what the reader selects or clicks. ReadOnlyEditor is the usual
// surface; the magazine's book pages are another.
export interface WritingSurfaceProps {
  comments: CommentData[];
  isRiffMode: boolean;
  activeHighlightIds: string[];
  pendingSelection: PendingSelection | null;
  currentUserId: string;
  onSelection: (selection: PendingSelection) => void;
  onReadQuoteSelection?: (
    selection: {
      text: string;
      start: number;
      end: number;
      rect: DOMRect;
    } | null
  ) => void;
  onHighlightClick: (commentIds: string[]) => void;
  onClearHighlight: () => void;
  // A photo's place: the text length before it, and that plus its position
  // among photos stacked with no text between them
  onImageComment?: (
    rect: DOMRect,
    selectionStart: number,
    selectionEnd: number
  ) => void;
  reactionStickers: Record<string, StickerItem[]>;
  onStickersDrawn: (ids: string[]) => void;
}

// Loaded on demand so modern-screenshot stays out of the initial read bundle
const QuoteCardModal = dynamic(() => import("./QuoteCardModal"), {
  ssr: false,
});

// Sent when a reader starts a comment on one piece, so that any other piece
// on the same page (the magazine shows several) drops its own unfinished one
const COMPOSE_EVENT = "riff:comment-compose";

export interface PieceReaderProps {
  piece: { id: string; currentContent: string };
  riffId: string | null;
  clubId: string | null;
  currentUser: CommentAuthor;
  initialComments: CommentData[];
  // Optional metadata for turning highlighted lines into shareable quote cards
  quoteContext?: QuoteCardContext;
  // Read mode shows the writing alone; riff mode adds highlights, the margin
  // of comments (a pop-up on phones) and commenting on a selection
  isRiffMode: boolean;
  // A comment or reply to open and scroll to once riff mode is on
  targetCommentId?: string;
  disableCommentCompose?: boolean;
  disableReplies?: boolean;
  onEditorReady?: () => void;
  // Shown above the writing, inside the same column
  header?: ReactNode;
  // Shown after the writing (and the read marker), inside the same column
  footer?: ReactNode;
  // Show comments in the phone pop-ups on every screen, for a layout with no
  // room for the comment margin (the magazine's page-turning view)
  popups?: boolean;
  // Draws the writing somewhere else (the magazine's book pages) in place of
  // the read-only editor here
  renderWriting?: (surface: WritingSurfaceProps) => ReactNode;
  // Editor extensions to leave out, by name (the magazine leaves out embeds
  // that are another way to present the piece)
  excludeExtensions?: string[];
  // Attached to a 1px marker after the writing, for read tracking
  endRef?: RefObject<HTMLDivElement | null>;
  // The row holds the writing column and, in riff mode, the comment margin
  className?: string;
  style?: CSSProperties;
  columnClassName?: string;
  columnStyle?: CSSProperties;
}

/**
 * One piece's writing with everything for commenting on it: highlights,
 * reactions, the comment margin, and the phone pop-ups. The page around it
 * (bars, titles, layout) belongs to whoever renders it: the read page shows
 * one, the magazine one per article.
 */
export default function PieceReader({
  piece,
  riffId,
  clubId,
  currentUser,
  initialComments,
  quoteContext,
  isRiffMode,
  targetCommentId,
  disableCommentCompose,
  disableReplies,
  onEditorReady,
  header,
  footer,
  popups,
  renderWriting,
  excludeExtensions,
  endRef,
  className,
  style,
  columnClassName,
  columnStyle,
}: PieceReaderProps) {
  const contentColumnRef = useRef<HTMLDivElement>(null);
  const hasNavigatedToComment = useRef(false);
  const [comments, setComments] = useState<CommentData[]>(initialComments);
  const [activeHighlightIds, setActiveHighlightIds] = useState<string[]>([]);
  const [pendingSelection, setPendingSelection] =
    useState<PendingSelection | null>(null);
  const [readQuotePill, setReadQuotePill] = useState<{
    text: string;
    start: number;
    end: number;
    rect: DOMRect;
  } | null>(null);
  const [quotePillHovered, setQuotePillHovered] = useState(false);
  const [quoteCardSelection, setQuoteCardSelection] = useState<{
    text: string;
    range: { start: number; end: number } | null;
  } | null>(null);
  const [publicOverride, setPublicOverride] = useState(false);

  const openQuoteCard = useCallback(
    (text: string, range?: { start: number; end: number } | null) => {
      const trimmed = text.trim();
      if (!trimmed || trimmed === "[Image]") return;
      setPendingSelection(null);
      setReadQuotePill(null);
      setActiveHighlightIds([]);
      window.getSelection()?.removeAllRanges();
      setQuoteCardSelection({ text: trimmed, range: range ?? null });
    },
    []
  );

  // In plain Read mode, drag-selecting any passage pops a floating "Quote card"
  // pill right above the selection so sharing a line never requires Riff mode.
  useEffect(() => {
    if (isRiffMode || !quoteContext) {
      setReadQuotePill(null);
      return;
    }

    const dismiss = () => setReadQuotePill(null);
    // On a phone the selection is changed by dragging its handles, which
    // sends the page no touch events: follow the selection itself, once it
    // has settled, so the pill quotes what is selected now.
    const isTouch = window.matchMedia("(pointer: coarse)").matches;
    let settle: number | undefined;
    const onSelectionChange = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || !sel.toString().trim()) {
        window.clearTimeout(settle);
        setReadQuotePill(null);
        return;
      }
      if (isTouch) {
        window.clearTimeout(settle);
        settle = window.setTimeout(onPointerUp, 300);
      }
    };
    const onPointerUp = () => {
      if (renderWriting) return;
      // Wait one tick so the browser finalizes click-to-deselect
      window.setTimeout(() => {
        const sel = window.getSelection();
        if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
          setReadQuotePill(null);
          return;
        }
        const prose = contentColumnRef.current?.querySelector(".ProseMirror");
        if (!prose) return;
        const range = sel.getRangeAt(0);
        if (
          !prose.contains(range.startContainer) ||
          !prose.contains(range.endContainer)
        ) {
          setReadQuotePill(null);
          return;
        }
        const raw = sel.toString();
        const text = raw.trim();
        const rect = range.getBoundingClientRect();
        if (!text || (rect.width === 0 && rect.height === 0)) {
          setReadQuotePill(null);
          return;
        }
        const beforeStart = document.createRange();
        beforeStart.selectNodeContents(prose);
        beforeStart.setEnd(range.startContainer, range.startOffset);
        const beforeEnd = document.createRange();
        beforeEnd.selectNodeContents(prose);
        beforeEnd.setEnd(range.endContainer, range.endOffset);
        // Use range.toString() (not sel.toString()) for trim offsets so they
        // match Range/textContent without browser-inserted paragraph newlines
        const rangeRaw = range.toString();
        const lead = rangeRaw.length - rangeRaw.trimStart().length;
        const trail = rangeRaw.length - rangeRaw.trimEnd().length;
        const start = beforeStart.toString().length + lead;
        const end = Math.max(start + 1, beforeEnd.toString().length - trail);
        setReadQuotePill({ text, start, end, rect });
      }, 10);
    };

    document.addEventListener("mouseup", onPointerUp);
    document.addEventListener("touchend", onPointerUp);
    document.addEventListener("selectionchange", onSelectionChange);
    window.addEventListener("scroll", dismiss, { passive: true });
    window.addEventListener("wheel", dismiss, { passive: true });
    window.addEventListener("keydown", dismiss);
    return () => {
      window.clearTimeout(settle);
      document.removeEventListener("mouseup", onPointerUp);
      document.removeEventListener("touchend", onPointerUp);
      document.removeEventListener("selectionchange", onSelectionChange);
      window.removeEventListener("scroll", dismiss);
      window.removeEventListener("wheel", dismiss);
      window.removeEventListener("keydown", dismiss);
    };
  }, [isRiffMode, quoteContext, renderWriting]);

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
  // Comments in pop-ups rather than a margin beside the writing
  const usePopups = isMobile || !!popups;
  const keyboardTriggerRef = useRef<HTMLInputElement>(null);

  // Only one piece on a page holds an unfinished comment at a time
  const hasPendingSelection = pendingSelection !== null;
  useEffect(() => {
    if (!hasPendingSelection) return;
    window.dispatchEvent(new CustomEvent(COMPOSE_EVENT, { detail: piece.id }));
  }, [hasPendingSelection, piece.id]);
  useEffect(() => {
    const onCompose = (event: Event) => {
      if ((event as CustomEvent<string>).detail !== piece.id) {
        setPendingSelection(null);
      }
    };
    window.addEventListener(COMPOSE_EVENT, onCompose);
    return () => window.removeEventListener(COMPOSE_EVENT, onCompose);
  }, [piece.id]);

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

  const surface: WritingSurfaceProps = {
    comments: isRiffMode ? visibleComments : [],
    isRiffMode,
    activeHighlightIds: shownActiveIds,
    pendingSelection,
    currentUserId: currentUser.id,
    onSelection: (sel) => {
      if (disableCommentCompose) return;
      // Focus hidden input synchronously within the touchend gesture
      // so iOS opens the keyboard before the compose modal mounts
      if (isMobile) keyboardTriggerRef.current?.focus();
      setPendingSelection(sel);
    },
    onReadQuoteSelection: quoteContext ? setReadQuotePill : undefined,
    onHighlightClick: handleHighlightClick,
    onClearHighlight: handleClearHighlight,
    onImageComment: isMobile ? undefined : handleImageComment,
    reactionStickers,
    onStickersDrawn: handleStickersDrawn,
  };

  return (
    <>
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

      <div className={className} style={style}>
        {/* Main content column */}
        <div
          ref={contentColumnRef}
          className={columnClassName}
          style={columnStyle}
        >
          {header}

          {/* Content — Tiptap read-only */}
          {renderWriting ? (
            renderWriting(surface)
          ) : (
            <ReadOnlyEditor
              {...surface}
              content={piece.currentContent}
              excludeExtensions={excludeExtensions}
              onEditorReady={onEditorReady}
              animateStickersOnSelect={!isMobile}
              celebrate={celebrate}
            />
          )}

          {/* End sentinel for read tracking */}
          <div ref={endRef} style={{ height: "1px" }} />

          {footer}
        </div>

        {/* Sidebar — desktop riff mode only */}
        {isRiffMode && !usePopups && (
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
            onShareQuote={quoteContext ? openQuoteCard : undefined}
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
                    onQuoteCard: quoteContext
                      ? () =>
                          openQuoteCard(pendingSelection.text, {
                            start: pendingSelection.start,
                            end: pendingSelection.end,
                          })
                      : undefined,
                    onClose: () => setPendingSelection(null),
                  }
                : null
            }
          />
        )}
      </div>

      {/* Mobile: compose modal for new comments */}
      {usePopups && pendingSelection && (
        <CommentComposeModal
          selection={pendingSelection}
          currentUser={currentUser}
          pieceId={piece.id}
          riffId={riffId}
          clubId={clubId}
          quoteColor={currentUserColor}
          onSubmit={handleNewComment}
          onReact={reactToSelection}
          onQuoteCard={
            quoteContext
              ? () =>
                  openQuoteCard(pendingSelection.text, {
                    start: pendingSelection.start,
                    end: pendingSelection.end,
                  })
              : undefined
          }
          onClose={() => setPendingSelection(null)}
        />
      )}

      {/* Mobile: centered modal for viewing comments */}
      {usePopups && (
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
          onShareQuote={quoteContext ? openQuoteCard : undefined}
        />
      )}

      {/* Floating Quote card pill on Read-mode text selection */}
      {!isRiffMode &&
        quoteContext &&
        readQuotePill &&
        typeof document !== "undefined" &&
        createPortal(
          (() => {
            const { rect } = readQuotePill;
            // A phone puts its own menu (Copy, Translate…) above the
            // selection, so the pill goes under it there, clear of the
            // selection's handle and never off the bottom of the screen.
            const isTouch = window.matchMedia("(pointer: coarse)").matches;
            const placeBelow = isTouch || rect.top < 72;
            const centerX = Math.max(
              84,
              Math.min(window.innerWidth - 84, rect.left + rect.width / 2)
            );
            const top = isTouch
              ? Math.min(rect.bottom + 32, window.innerHeight - 64)
              : placeBelow
                ? rect.bottom + 10
                : rect.top - 10;
            return (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() =>
                  openQuoteCard(readQuotePill.text, {
                    start: readQuotePill.start,
                    end: readQuotePill.end,
                  })
                }
                onMouseEnter={() => setQuotePillHovered(true)}
                onMouseLeave={() => setQuotePillHovered(false)}
                style={{
                  position: "fixed",
                  top: `${top}px`,
                  left: `${centerX}px`,
                  transform: placeBelow
                    ? "translate(-50%, 0)"
                    : "translate(-50%, -100%)",
                  zIndex: 80,
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  padding: "7px 14px",
                  backgroundColor: quotePillHovered ? "#00FF66" : "#FFFFFF",
                  color: "#000000",
                  border: "2px solid #000000",
                  boxShadow: quotePillHovered
                    ? "4px 4px 0px 0px #000000"
                    : "4px 4px 0px 0px #00FF66",
                  fontFamily: "var(--font-dm-sans), sans-serif",
                  fontSize: "13px",
                  fontWeight: 500,
                  lineHeight: 1,
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                  transition:
                    "background-color 0.12s ease, box-shadow 0.12s ease",
                }}
              >
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 16 16"
                  fill="none"
                  aria-hidden="true"
                >
                  <rect
                    x="1.5"
                    y="1.5"
                    width="13"
                    height="13"
                    stroke="#000000"
                    strokeWidth="1.5"
                  />
                  <path
                    d="M4.5 6.5H11.5M4.5 9.5H9"
                    stroke="#000000"
                    strokeWidth="1.5"
                    strokeLinecap="square"
                  />
                </svg>
                Quote card
              </button>
            );
          })(),
          document.body
        )}

      {/* Shareable quote card composer */}
      {quoteContext && quoteCardSelection && (
        <QuoteCardModal
          isOpen
          quote={quoteCardSelection.text}
          range={quoteCardSelection.range}
          context={{
            ...quoteContext,
            isPublic: Boolean(quoteContext.isPublic || publicOverride),
          }}
          onPublicEnabled={() => setPublicOverride(true)}
          onClose={() => setQuoteCardSelection(null)}
        />
      )}
    </>
  );
}
