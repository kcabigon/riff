"use client";

import CommentText from "@/components/read/CommentText";
import type { Mention } from "@/lib/comment-mentions";
import MentionComposer, {
  useMentionDraft,
} from "@/components/read/MentionComposer";

import { useEffect, useRef, useState, useCallback, useMemo } from "react";
import Avatar from "@/components/shared/Avatar";
import CommentPopover from "./CommentPopover";
import ReactionRow from "./ReactionRow";
import { ReactionAnchor } from "@/hooks/useCommentReactions";
import ReplyThread, { ReplyData } from "./ReplyThread";
import AvatarStack from "@/components/shared/AvatarStack";
import ThreeDotButton from "@/components/shared/ThreeDotButton";
import type { DropdownItem } from "@/components/shared/Dropdown";
import CommentButton from "./CommentButton";
import DestructiveButton from "@/components/DestructiveButton";
import { AUTHOR_COLORS, buildAuthorColorMap } from "./ReadOnlyEditor";
import { timeAgo } from "@/lib/timeAgo";
import { CommentAuthor } from "@/types";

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

interface PendingCommentProps {
  selection: PendingSelection;
  currentUser: CommentAuthor;
  pieceId: string;
  riffId: string | null;
  clubId: string | null;
  onSubmit: (
    comment: Omit<CommentData, "replies"> & { replies?: ReplyData[] }
  ) => void;
  onReact: (emoji: string) => void;
  onQuoteCard?: () => void;
  onClose: () => void;
}

interface CommentSidebarProps {
  initialExpandedId?: string;
  comments: CommentData[];
  activeHighlightIds: string[];
  currentUserId: string;
  currentUser: CommentAuthor;
  pieceId: string;
  riffId: string | null;
  clubId: string | null;
  onDelete: (commentId: string) => void;
  onUpdate: (
    commentId: string,
    newContent: string,
    mentions: Mention[]
  ) => Promise<void>;
  onReplyAdded: (commentId: string, reply: ReplyData) => void;
  onReplyUpdated: (
    commentId: string,
    replyId: string,
    newContent: string,
    mentions: Mention[]
  ) => void;
  onReplyDeleted: (commentId: string, replyId: string) => void;
  disableReplies?: boolean;
  onCommentClick?: (commentId: string) => void;
  contentColumnRef: React.RefObject<HTMLDivElement | null>;
  pendingSelection?: PendingSelection | null;
  pendingCommentProps?: PendingCommentProps | null;
  // Reaction groups keyed by their lead comment's id (see lib/reactions)
  reactionGroups?: Record<string, CommentData[]>;
  // Reacted passages whose sticker is on the page (see placedComments)
  stickeredIds?: string[];
  onReact?: (anchor: ReactionAnchor, emoji: string) => void;
  onUnreact?: (removeIds: string[], remainingIds: string[]) => void;
  onShareQuote?: (
    quote: string,
    range?: { start: number; end: number } | null
  ) => void;
}

function CommentCard({
  comment,
  isActive,
  isOwn,
  isEditing,
  isExpanded,
  onDelete,
  onEdit,
  onSave,
  onCancelEdit,
  onActivate,
  onToggleReplies,
  onReplyAdded,
  onReplyUpdated,
  onReplyDeleted,
  currentUser,
  pieceId,
  riffId,
  clubId,
  disableReplies = false,
  color,
  showQuote,
  colorShadow = true,
  onShareQuote,
}: {
  comment: CommentData;
  isActive: boolean;
  isOwn: boolean;
  isEditing: boolean;
  isExpanded: boolean;
  onDelete: () => void;
  onEdit: () => void;
  onSave: (newContent: string, mentions: Mention[]) => Promise<void>;
  onCancelEdit: () => void;
  onActivate: () => void;
  onToggleReplies: () => void;
  onReplyAdded: (reply: ReplyData) => void;
  onReplyUpdated: (
    replyId: string,
    newContent: string,
    mentions: Mention[]
  ) => void;
  onReplyDeleted: (replyId: string) => void;
  currentUser: CommentAuthor;
  pieceId: string;
  riffId: string | null;
  clubId: string | null;
  disableReplies?: boolean;
  color: string;
  showQuote?: boolean;
  colorShadow?: boolean;
  onShareQuote?: (
    quote: string,
    range?: { start: number; end: number } | null
  ) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const editDraft = useMentionDraft();
  const [saving, setSaving] = useState(false);
  const textareaRef = useRef<HTMLElement>(null);

  const MAX_REPLY_AVATARS = 3;

  const replyAuthors = useMemo(() => {
    const seen = new Set<string>();
    return comment.replies
      .filter((r) => {
        if (seen.has(r.authorId)) return false;
        seen.add(r.authorId);
        return true;
      })
      .map((r) => r.author);
  }, [comment.replies]);

  const visibleReplyAuthors = replyAuthors.slice(0, MAX_REPLY_AVATARS);
  const overflowCount = replyAuthors.length - MAX_REPLY_AVATARS;

  // Focus the edit box when it opens. The composer grows with its content
  // and starts with the cursor after the last word.
  useEffect(() => {
    if (!isEditing) return;
    requestAnimationFrame(() => textareaRef.current?.focus());
  }, [isEditing]);

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await fetch(`/api/comments/${comment.id}`, { method: "DELETE" });
      onDelete();
    } catch (err) {
      console.error("Error deleting comment:", err);
      setDeleting(false);
    }
  };

  const handleSave = async () => {
    // Sent untrimmed: mention positions count from the start of this text,
    // and the server trims both together.
    if (!editDraft.text.trim()) return;
    setSaving(true);
    try {
      await onSave(editDraft.text, editDraft.mentions);
    } catch (err) {
      console.error("Error updating comment:", err);
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    onCancelEdit();
  };

  // Every edit starts from the comment as it stands now
  const startEdit = () => {
    editDraft.update({
      text: comment.content,
      mentions: comment.mentions ?? [],
    });
    onEdit();
  };

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={() => {
        if (!disableReplies && !isEditing && !confirmingDelete)
          onToggleReplies();
      }}
      style={{
        position: "relative",
        border: isActive || hovered ? "2px solid #000000" : "2px solid #E6E6E6",
        backgroundColor: "#FFFFFF",
        boxShadow: isActive && colorShadow ? `4px 4px 0 ${color}` : "none",
        padding: "12px",
        transition:
          "border-color 0.15s ease, background-color 0.15s ease, box-shadow 0.15s ease",
        cursor:
          isEditing || confirmingDelete || disableReplies
            ? "default"
            : "pointer",
      }}
    >
      {/* Header row */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "8px",
          marginBottom: "8px",
        }}
      >
        <Avatar user={comment.author} size={32} />

        <div style={{ flex: 1, minWidth: 0 }}>
          <span
            style={{
              fontFamily: "var(--font-dm-sans)",
              fontSize: "13px",
              fontWeight: 500,
              color: "#000000",
            }}
          >
            {comment.author.name || comment.author.username || "Unknown"}
          </span>
          <span
            style={{
              fontFamily: "var(--font-dm-sans)",
              fontSize: "11px",
              fontWeight: 300,
              color: "#808080",
              marginLeft: "6px",
            }}
          >
            {timeAgo(comment.createdAt)}
          </span>
        </div>

        {(() => {
          const canQuote =
            !!onShareQuote &&
            !!comment.selectedText &&
            comment.selectedText !== "[Image]";
          const menuItems: DropdownItem[] = [
            ...(canQuote
              ? [
                  {
                    type: "action" as const,
                    label: "Quote card",
                    onClick: () =>
                      onShareQuote(
                        comment.selectedText,
                        comment.selectionStart != null &&
                          comment.selectionEnd != null
                          ? {
                              start: comment.selectionStart,
                              end: comment.selectionEnd,
                            }
                          : null
                      ),
                  },
                ]
              : []),
            ...(canQuote && isOwn ? [{ type: "divider" as const }] : []),
            ...(isOwn
              ? [
                  {
                    type: "action" as const,
                    label: "Edit",
                    onClick: startEdit,
                  },
                  {
                    type: "action" as const,
                    label: "Delete",
                    color: "#DC2626",
                    onClick: () => setConfirmingDelete(true),
                  },
                ]
              : []),
          ];
          if (menuItems.length === 0 || isEditing || confirmingDelete) {
            return null;
          }
          return (
            <div
              onClick={(e) => {
                e.stopPropagation();
                onActivate();
              }}
              style={{ flexShrink: 0 }}
            >
              <ThreeDotButton variant="light" align="right" items={menuItems} />
            </div>
          );
        })()}
      </div>

      {/* Comment content or edit mode */}
      {isEditing ? (
        <div onClick={(e) => e.stopPropagation()}>
          <MentionComposer
            draft={editDraft}
            pieceId={pieceId}
            riffId={riffId}
            ref={textareaRef}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) handleSave();
              if (e.key === "Escape") handleCancel();
            }}
            placeholder="Edit comment… Type @ to mention someone"
            rows={3}
            style={{
              width: "100%",
              resize: "none",
              overflow: "hidden",
              border: "1px solid #E6E6E6",
              padding: "6px 8px",
              fontFamily: "var(--font-dm-sans)",
              fontSize: "13px",
              lineHeight: 1.5,
              outline: "none",
              boxSizing: "border-box",
            }}
          />
          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
              alignItems: "center",
              gap: "8px",
              marginTop: "8px",
            }}
          >
            <button
              onClick={handleCancel}
              style={{
                background: "none",
                border: "none",
                cursor: "pointer",
                fontFamily: "var(--font-dm-sans)",
                fontSize: "13px",
                fontWeight: 300,
                color: "#808080",
              }}
            >
              Cancel
            </button>
            <CommentButton
              onClick={handleSave}
              disabled={saving || !editDraft.text.trim()}
              loading={saving}
            >
              Save
            </CommentButton>
          </div>
        </div>
      ) : (
        <>
          {showQuote && comment.selectedText && (
            <p
              style={{
                fontFamily: "var(--font-playfair)",
                fontSize: "13px",
                color: "#808080",
                margin: "0 0 8px 0",
                fontStyle: "italic",
                borderLeft: `2px solid ${color}`,
                paddingLeft: "8px",
                overflowWrap: "break-word",
              }}
            >
              {comment.selectedText}
            </p>
          )}
          <p
            style={{
              fontFamily: "var(--font-dm-sans)",
              fontSize: "13px",
              fontWeight: 300,
              color: "#000000",
              margin: 0,
              lineHeight: 1.5,
              wordBreak: "break-word",
              whiteSpace: "pre-wrap",
            }}
          >
            <CommentText text={comment.content} mentions={comment.mentions} />
          </p>
          {confirmingDelete && (
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                position: "absolute",
                inset: 0,
                backgroundColor: "rgba(248,248,248,0.97)",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: "12px",
              }}
            >
              <p
                style={{
                  fontFamily: "var(--font-dm-sans)",
                  fontSize: "11px",
                  fontWeight: 300,
                  color: "#000000",
                  margin: 0,
                  textAlign: "center",
                }}
              >
                Delete this comment?
              </p>
              <div
                style={{ display: "flex", alignItems: "center", gap: "8px" }}
              >
                <button
                  onClick={() => setConfirmingDelete(false)}
                  style={{
                    background: "none",
                    border: "none",
                    cursor: "pointer",
                    fontFamily: "var(--font-dm-sans)",
                    fontSize: "11px",
                    fontWeight: 300,
                    color: "#808080",
                  }}
                >
                  Cancel
                </button>
                <DestructiveButton onClick={handleDelete} loading={deleting}>
                  {deleting ? "Deleting..." : "Delete"}
                </DestructiveButton>
              </div>
            </div>
          )}
        </>
      )}

      {/* Expanded reply thread */}
      {!disableReplies && isExpanded && (
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            marginTop: "10px",
            borderTop: "1px solid #E6E6E6",
            paddingTop: "10px",
          }}
        >
          <ReplyThread
            replies={comment.replies}
            parentId={comment.id}
            pieceId={pieceId}
            riffId={riffId}
            clubId={clubId}
            currentUser={currentUser}
            onReplyAdded={onReplyAdded}
            onReplyUpdated={onReplyUpdated}
            onReplyDeleted={onReplyDeleted}
            onCancel={onToggleReplies}
          />
        </div>
      )}

      {/* Collapsed state: reply count always visible when replies exist */}
      {!disableReplies && !isExpanded && replyAuthors.length > 0 && (
        <div
          style={{
            marginTop: "10px",
            borderTop: "1px solid #E6E6E6",
            paddingTop: "10px",
            display: "flex",
            alignItems: "center",
            gap: "6px",
          }}
        >
          <AvatarStack users={visibleReplyAuthors} size={24} />
          {overflowCount > 0 && (
            <span
              style={{
                fontFamily: "var(--font-dm-sans)",
                fontSize: "11px",
                fontWeight: 300,
                color: "#808080",
              }}
            >
              +{overflowCount}
            </span>
          )}
          <span
            style={{
              fontFamily: "var(--font-dm-sans)",
              fontSize: "11px",
              fontWeight: 300,
              color: "#808080",
            }}
          >
            {comment.replies.length}{" "}
            {comment.replies.length === 1 ? "reply" : "replies"}
          </span>
        </div>
      )}
    </div>
  );
}

export default function CommentSidebar({
  initialExpandedId,
  comments,
  activeHighlightIds,
  currentUserId,
  currentUser,
  pieceId,
  riffId,
  clubId,
  onDelete,
  onUpdate,
  onReplyAdded,
  onReplyUpdated,
  onReplyDeleted,
  disableReplies,
  onCommentClick,
  contentColumnRef,
  pendingSelection,
  pendingCommentProps,
  reactionGroups = {},
  stickeredIds = [],
  onReact,
  onUnreact,
  onShareQuote,
}: CommentSidebarProps) {
  const sidebarRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const authorColors = useMemo(() => buildAuthorColorMap(comments), [comments]);
  // A reacted passage that wears its sticker on the page (in the text or on
  // an image) only joins the margin while that passage is selected. One
  // without a sticker (edited text, a passage that can't be found) always
  // stays in the margin, so it's still seen.
  const placedComments = useMemo(
    () =>
      comments.filter(
        (c) =>
          !reactionGroups[c.id] ||
          !stickeredIds.includes(c.id) ||
          c.selectionStart === null ||
          activeHighlightIds.includes(c.id)
      ),
    [comments, reactionGroups, stickeredIds, activeHighlightIds]
  );
  const [positions, setPositions] = useState<Record<string, number>>({});
  const [unplacedImageIds, setUnplacedImageIds] = useState<string[]>([]);
  const [minHeight, setMinHeight] = useState(0);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(
    initialExpandedId ?? null
  );
  // Measure actual rendered height of a comment card
  const getCardHeight = (id: string) => {
    const el = cardRefs.current[id];
    return el ? el.offsetHeight : 90;
  };

  // Bidirectional positioning algorithm:
  // 1. Pin the priority item (active/pending) to its highlight's Y position
  // 2. Position items BELOW the priority working downward
  // 3. Position items ABOVE the priority working upward
  const updatePositions = useCallback(() => {
    if (!contentColumnRef?.current || !sidebarRef.current) return;

    const sidebarRect = sidebarRef.current.getBoundingClientRect();
    const sidebarScrollTop = sidebarRect.top + window.scrollY;

    const GAP = 8;

    // Build items list with mark positions
    const items: { id: string; markTop: number }[] = [];
    const missingImageIds: string[] = [];

    for (const comment of placedComments) {
      // Check both text highlights (mark) and image highlights (img).
      // Images carry data-comment-ids with every comment attached to them so
      // stacked or multi-comment photos resolve straight to their exact <img>.
      const el = document.querySelector(
        `mark[data-comment-id="${comment.id}"], img[data-comment-id="${comment.id}"], img[data-comment-ids~="${comment.id}"]`
      );
      if (el) {
        const elRect = el.getBoundingClientRect();
        const markTop = elRect.top + window.scrollY - sidebarScrollTop;
        items.push({ id: comment.id, markTop });
      } else if (
        comment.selectedText === "[Image]" &&
        comment.selectionStart !== null
      ) {
        // Photo was removed or its stack index is now out of range — keep the
        // comment visible in the unanchored section without pinning it to another photo.
        missingImageIds.push(comment.id);
      }
    }

    setUnplacedImageIds((prev) =>
      prev.length === missingImageIds.length &&
      prev.every((id, idx) => id === missingImageIds[idx])
        ? prev
        : missingImageIds
    );

    // Add pending selection
    if (pendingSelection && pendingSelection.start >= 0) {
      // Check for text highlight or image highlight
      const pendingEl = document.querySelector(
        `mark[data-comment-id="__pending__"], img[data-comment-id="__pending__"], img[data-comment-ids~="__pending__"]`
      );
      if (pendingEl) {
        const elRect = pendingEl.getBoundingClientRect();
        const markTop = elRect.top + window.scrollY - sidebarScrollTop;
        items.push({ id: "__pending__", markTop });
      } else {
        const markTop =
          pendingSelection.rect.top + window.scrollY - sidebarScrollTop;
        items.push({ id: "__pending__", markTop });
      }
    }

    // Sort by markTop (document order)
    items.sort((a, b) => a.markTop - b.markTop);

    if (items.length === 0) {
      setPositions({});
      setMinHeight(0);
      return;
    }

    // Find the priority item (pending, or topmost active highlight in document order)
    const priorityId = pendingSelection
      ? "__pending__"
      : (items.find((i) => activeHighlightIds.includes(i.id))?.id ?? null);
    const priorityIndex = priorityId
      ? items.findIndex((i) => i.id === priorityId)
      : -1;

    const newPositions: Record<string, number> = {};

    if (priorityIndex >= 0) {
      // Pin the priority item to its ideal position
      const priority = items[priorityIndex];
      newPositions[priority.id] = priority.markTop;

      // Position items BELOW the priority (working downward)
      let nextTop = priority.markTop + getCardHeight(priority.id) + GAP;
      for (let i = priorityIndex + 1; i < items.length; i++) {
        const item = items[i];
        const idealTop = item.markTop;
        const top = Math.max(idealTop, nextTop);
        newPositions[item.id] = top;
        nextTop = top + getCardHeight(item.id) + GAP;
      }

      // Position items ABOVE the priority (working upward)
      let nextBottom = priority.markTop - GAP;
      for (let i = priorityIndex - 1; i >= 0; i--) {
        const item = items[i];
        const idealTop = item.markTop;
        const height = getCardHeight(item.id);
        // The card's bottom edge must not exceed nextBottom
        const top = Math.min(idealTop, nextBottom - height);
        newPositions[item.id] = top;
        nextBottom = top - GAP;
      }
    } else {
      // No priority — simple top-down layout
      let nextTop = 0;
      for (const item of items) {
        const top = Math.max(item.markTop, nextTop);
        newPositions[item.id] = top;
        nextTop = top + getCardHeight(item.id) + GAP;
      }
    }

    setPositions(newPositions);

    // Calculate min height from the lowest positioned item
    let maxBottom = 0;
    for (const item of items) {
      const top = newPositions[item.id] ?? 0;
      maxBottom = Math.max(maxBottom, top + getCardHeight(item.id));
    }
    setMinHeight(maxBottom + 40);
  }, [placedComments, contentColumnRef, pendingSelection, activeHighlightIds]);

  // Recalculate on mount, scroll, resize, and when comments change
  useEffect(() => {
    updatePositions();

    // Use a small delay to let highlights render first
    const timer = setTimeout(updatePositions, 200);

    window.addEventListener("scroll", updatePositions, { passive: true });
    window.addEventListener("resize", updatePositions);

    return () => {
      clearTimeout(timer);
      window.removeEventListener("scroll", updatePositions);
      window.removeEventListener("resize", updatePositions);
    };
  }, [updatePositions]);

  // Recalculate when active highlight or pending selection changes
  useEffect(() => {
    // Run twice — once immediately for fast response, once after render for measured heights
    updatePositions();
    const timer = setTimeout(updatePositions, 150);
    return () => clearTimeout(timer);
  }, [activeHighlightIds, pendingSelection, updatePositions]);

  // Recalculate when a card enters/exits edit mode or reply thread (height changes)
  useEffect(() => {
    const timer = setTimeout(updatePositions, 50);
    return () => clearTimeout(timer);
  }, [editingId, expandedId, updatePositions]);

  // Collapse reply thread when clicking outside the expanded card
  useEffect(() => {
    if (!expandedId) return;
    function handleClickOutside(e: MouseEvent) {
      const target = e.target as Node | null;
      const targetEl =
        target instanceof Element ? target : target?.parentElement;
      if (targetEl?.closest("[data-mention-menu]")) {
        return;
      }
      const el = cardRefs.current[expandedId!];
      if (el && !el.contains(target)) {
        setExpandedId(null);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [expandedId]);

  // Recalculate whenever any card changes height (e.g. textarea expanding)
  useEffect(() => {
    let timeoutId: ReturnType<typeof setTimeout>;
    const observer = new ResizeObserver(() => {
      clearTimeout(timeoutId);
      timeoutId = setTimeout(updatePositions, 50);
    });
    for (const el of Object.values(cardRefs.current)) {
      if (el) observer.observe(el);
    }
    return () => {
      observer.disconnect();
      clearTimeout(timeoutId);
    };
  }, [placedComments, updatePositions]);

  const anchoredComments = placedComments.filter(
    (c) => c.selectionStart !== null && !unplacedImageIds.includes(c.id)
  );
  const unanchoredComments = placedComments.filter(
    (c) => c.selectionStart === null || unplacedImageIds.includes(c.id)
  );

  return (
    <div
      ref={sidebarRef}
      style={{
        width: "300px",
        flexShrink: 0,
        position: "relative",
        minHeight: `${Math.max(minHeight, 100)}px`,
        overflow: "visible",
      }}
    >
      {comments.length === 0 && !pendingCommentProps && (
        <p
          style={{
            fontFamily: "var(--font-dm-sans)",
            fontSize: "14px",
            fontWeight: 300,
            color: "#9C9C9C",
            margin: 0,
            paddingTop: "32px",
            textAlign: "center",
          }}
        >
          No comments yet.
          <br />
          Select text to comment.
        </p>
      )}

      {anchoredComments.map((comment) => {
        const isActive = activeHighlightIds.includes(comment.id);
        const top = positions[comment.id];

        // Don't render cards whose highlight mark couldn't be found in the DOM —
        // they'd stack at top:0 and obscure real comments
        if (top === undefined) return null;

        return (
          <div
            key={comment.id}
            ref={(el) => {
              cardRefs.current[comment.id] = el;
            }}
            data-sidebar-comment-id={comment.id}
            onClick={() => onCommentClick?.(comment.id)}
            style={{
              position: "absolute",
              top: `${top}px`,
              left: 0,
              right: 0,
              cursor: "pointer",
              transition: "top 0.2s ease",
            }}
          >
            {reactionGroups[comment.id] ? (
              <div>
                <ReactionRow
                  members={reactionGroups[comment.id]}
                  currentUserId={currentUserId}
                  onReact={(emoji) => onReact?.(comment, emoji)}
                  onUnreact={(removeIds, remainingIds) =>
                    onUnreact?.(removeIds, remainingIds)
                  }
                  color={authorColors[comment.authorId] || AUTHOR_COLORS[0]}
                />
                {isActive &&
                  onShareQuote &&
                  comment.selectedText &&
                  comment.selectedText !== "[Image]" && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onShareQuote(
                          comment.selectedText,
                          comment.selectionStart != null &&
                            comment.selectionEnd != null
                            ? {
                                start: comment.selectionStart,
                                end: comment.selectionEnd,
                              }
                            : null
                        );
                      }}
                      style={{
                        marginTop: "6px",
                        background: "none",
                        border: "none",
                        padding: "2px 0",
                        cursor: "pointer",
                        fontFamily: "var(--font-dm-sans)",
                        fontSize: "11px",
                        fontWeight: 500,
                        color: "#808080",
                        textDecoration: "underline",
                        textUnderlineOffset: "3px",
                      }}
                    >
                      Quote card
                    </button>
                  )}
              </div>
            ) : (
              <CommentCard
                comment={comment}
                isActive={isActive}
                isOwn={comment.authorId === currentUserId}
                isEditing={editingId === comment.id}
                isExpanded={expandedId === comment.id}
                onDelete={() => onDelete(comment.id)}
                onEdit={() => setEditingId(comment.id)}
                onSave={async (newContent, mentions) => {
                  await onUpdate(comment.id, newContent, mentions);
                  setEditingId(null);
                }}
                onCancelEdit={() => setEditingId(null)}
                onActivate={() => onCommentClick?.(comment.id)}
                onToggleReplies={() =>
                  setExpandedId(expandedId === comment.id ? null : comment.id)
                }
                onReplyAdded={(reply) => onReplyAdded(comment.id, reply)}
                onReplyUpdated={(replyId, newContent, mentions) =>
                  onReplyUpdated(comment.id, replyId, newContent, mentions)
                }
                onReplyDeleted={(replyId) =>
                  onReplyDeleted(comment.id, replyId)
                }
                currentUser={currentUser}
                pieceId={pieceId}
                riffId={riffId}
                clubId={clubId}
                disableReplies={disableReplies}
                color={authorColors[comment.authorId] || AUTHOR_COLORS[0]}
                onShareQuote={onShareQuote}
              />
            )}
          </div>
        );
      })}

      {/* Pending comment compose — positioned among other comments */}
      {pendingCommentProps && (
        <div
          ref={(el) => {
            cardRefs.current["__pending__"] = el;
          }}
          style={{
            position: "absolute",
            top: `${positions["__pending__"] ?? 0}px`,
            left: 0,
            right: 0,
            transition: "top 0.2s ease",
          }}
        >
          <CommentPopover
            selection={pendingCommentProps.selection}
            currentUser={pendingCommentProps.currentUser}
            pieceId={pendingCommentProps.pieceId}
            riffId={pendingCommentProps.riffId}
            clubId={pendingCommentProps.clubId}
            onSubmit={pendingCommentProps.onSubmit}
            onReact={pendingCommentProps.onReact}
            onQuoteCard={pendingCommentProps.onQuoteCard}
            onClose={pendingCommentProps.onClose}
          />
        </div>
      )}

      {/* Unanchored comments — shown below anchored cards with a subtle label */}
      {unanchoredComments.length > 0 &&
        (() => {
          const GAP = 24;
          const dividerTop = minHeight > 0 ? minHeight - 40 + GAP : GAP;
          return (
            <>
              <div
                style={{
                  marginTop: `${dividerTop}px`,
                  height: "1px",
                  backgroundColor: "#E6E6E6",
                }}
              />

              <span
                style={{
                  display: "block",
                  marginTop: `${GAP}px`,
                  marginBottom: "12px",
                  fontFamily: "var(--font-dm-sans)",
                  fontSize: "11px",
                  fontWeight: 300,
                  color: "#808080",
                }}
              >
                On edited text · {unanchoredComments.length}
              </span>

              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "8px",
                }}
              >
                {unanchoredComments.map((comment) => (
                  <div
                    key={comment.id}
                    ref={(el) => {
                      cardRefs.current[comment.id] = el;
                    }}
                    data-sidebar-comment-id={comment.id}
                    onClick={() => onCommentClick?.(comment.id)}
                    style={{ cursor: "pointer" }}
                  >
                    {reactionGroups[comment.id] ? (
                      <ReactionRow
                        members={reactionGroups[comment.id]}
                        currentUserId={currentUserId}
                        onReact={(emoji) => onReact?.(comment, emoji)}
                        onUnreact={(removeIds, remainingIds) =>
                          onUnreact?.(removeIds, remainingIds)
                        }
                        color={
                          authorColors[comment.authorId] || AUTHOR_COLORS[0]
                        }
                        quote={comment.selectedText}
                      />
                    ) : (
                      <CommentCard
                        comment={comment}
                        isActive={activeHighlightIds.includes(comment.id)}
                        isOwn={comment.authorId === currentUserId}
                        isEditing={editingId === comment.id}
                        isExpanded={expandedId === comment.id}
                        onDelete={() => onDelete(comment.id)}
                        onEdit={() => setEditingId(comment.id)}
                        onSave={async (newContent, mentions) => {
                          await onUpdate(comment.id, newContent, mentions);
                          setEditingId(null);
                        }}
                        onCancelEdit={() => setEditingId(null)}
                        onActivate={() => onCommentClick?.(comment.id)}
                        onToggleReplies={() =>
                          setExpandedId(
                            expandedId === comment.id ? null : comment.id
                          )
                        }
                        onReplyAdded={(reply) =>
                          onReplyAdded(comment.id, reply)
                        }
                        onReplyUpdated={(replyId, newContent, mentions) =>
                          onReplyUpdated(
                            comment.id,
                            replyId,
                            newContent,
                            mentions
                          )
                        }
                        onReplyDeleted={(replyId) =>
                          onReplyDeleted(comment.id, replyId)
                        }
                        currentUser={currentUser}
                        pieceId={pieceId}
                        riffId={riffId}
                        clubId={clubId}
                        disableReplies={disableReplies}
                        color={
                          authorColors[comment.authorId] || AUTHOR_COLORS[0]
                        }
                        showQuote
                        colorShadow={false}
                        onShareQuote={onShareQuote}
                      />
                    )}
                  </div>
                ))}
              </div>
            </>
          );
        })()}
    </div>
  );
}
