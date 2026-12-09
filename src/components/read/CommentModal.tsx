"use client";

import CommentText from "@/components/read/CommentText";
import type { Mention } from "@/lib/comment-mentions";

import MentionComposer, {
  useMentionDraft,
} from "@/components/read/MentionComposer";

import { useCallback, useEffect, useRef, useState } from "react";
import Avatar from "@/components/shared/Avatar";
import ReplyThread, { ReplyData, ReplyThreadHandle } from "./ReplyThread";
import ThreeDotButton from "@/components/shared/ThreeDotButton";
import type { DropdownItem } from "@/components/shared/Dropdown";
import CommentButton from "./CommentButton";
import ReactionRow from "./ReactionRow";
import { passageKey } from "@/lib/reactions";
import { ReactionAnchor } from "@/hooks/useCommentReactions";
import DestructiveButton from "@/components/DestructiveButton";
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

interface CommentModalProps {
  comments: CommentData[];
  currentUserId: string;
  currentUser: CommentAuthor;
  pieceId: string;
  riffId: string | null;
  clubId: string | null;
  authorColorMap: Record<string, string>;
  onClose: () => void;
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
  // Reaction groups keyed by their lead comment's id (see lib/reactions)
  reactionGroups?: Record<string, CommentData[]>;
  onReact?: (anchor: ReactionAnchor, emoji: string) => void;
  onUnreact?: (removeIds: string[], remainingIds: string[]) => void;
  onShareQuote?: (
    quote: string,
    range?: { start: number; end: number } | null
  ) => void;
}

export default function CommentModal({
  comments,
  currentUserId,
  currentUser,
  pieceId,
  riffId,
  clubId,
  authorColorMap,
  onClose,
  onDelete,
  onUpdate,
  onReplyAdded,
  onReplyUpdated,
  onReplyDeleted,
  reactionGroups = {},
  onReact,
  onUnreact,
  onShareQuote,
}: CommentModalProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isEditing, setIsEditing] = useState(false);
  const editDraft = useMentionDraft();
  const { clear: clearEdit } = editDraft;
  const [saving, setSaving] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const mentionDraft = useMentionDraft();
  const { text: replyText, clear: clearDraft } = mentionDraft;
  const [replySubmitting, setReplySubmitting] = useState(false);
  const [replyFocused, setReplyFocused] = useState(false);
  const [isEditingReply, setIsEditingReply] = useState(false);
  const [isConfirmingReplyDelete, setIsConfirmingReplyDelete] = useState(false);
  const [isOverflowing, setIsOverflowing] = useState(false);
  const [isAtBottom, setIsAtBottom] = useState(false);
  const [position, setPosition] = useState<{
    top?: string;
    bottom?: string;
    left: string;
    transform: string;
    maxHeight: string;
  }>({
    top: "50%",
    left: "50%",
    transform: "translate(-50%, -50%)",
    maxHeight: "70vh",
  });
  const scrollRef = useRef<HTMLDivElement>(null);
  const keyboardTriggerRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLElement>(null);
  const replyTextareaRef = useRef<HTMLElement>(null);
  const replyAbortRef = useRef<AbortController | null>(null);
  const replyThreadRef = useRef<ReplyThreadHandle>(null);
  const comment = comments[currentIndex] ?? null;
  const trimmedReplyText = replyText.trim();

  useEffect(() => {
    return () => replyAbortRef.current?.abort();
  }, []);

  // Detect whether scroll content overflows the container and whether the user
  // has scrolled to the bottom. Used to show/hide the fade gradient and size
  // the bottom padding so it only appears when there's content to scroll past.
  const checkOverflow = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    // Subtract bottom padding so it doesn't inflate scrollHeight and falsely
    // trigger overflow when content actually fits within the container.
    const paddingBottom = parseFloat(getComputedStyle(el).paddingBottom) || 0;
    const contentOverflows = el.scrollHeight - paddingBottom > el.clientHeight;
    setIsOverflowing(contentOverflows);
    setIsAtBottom(el.scrollHeight - el.scrollTop - el.clientHeight < 4);
  }, []);

  // Re-check when container size changes (viewport resize, keyboard open/close)
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver(checkOverflow);
    ro.observe(el);
    return () => ro.disconnect();
  }, [checkOverflow]);

  // Re-check when content changes (replies added/deleted, navigation)
  useEffect(() => {
    requestAnimationFrame(checkOverflow);
  }, [comment?.replies, currentIndex, checkOverflow]);

  // When a reply textarea is focused or a reply is being edited, iOS fires a
  // scroll-to-focus on the page even though the textarea is inside a
  // position:fixed modal. This shifts which essay content is visible through
  // the backdrop below the card, making bright/white content appear nearly
  // white at 40% opacity. Snap back to the pre-focus scroll position to keep
  // the backdrop uniform.
  useEffect(() => {
    if (!replyFocused && !isEditingReply) return;
    const savedY = window.scrollY;
    let snapping = false;
    const onScroll = () => {
      if (snapping || Math.abs(window.scrollY - savedY) < 2) return;
      snapping = true;
      window.scrollTo(0, savedY);
      setTimeout(() => {
        snapping = false;
      }, 100);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [replyFocused, isEditingReply]);

  // Reposition above the iOS keyboard whenever any textarea is active.
  // When keyboard is active, anchor to the bottom of the visual viewport
  // (just above the keyboard) rather than centering, so there's no gap.
  useEffect(() => {
    if (!isEditing && !replyFocused && !isEditingReply) {
      setPosition({
        top: "50%",
        bottom: undefined,
        left: "50%",
        transform: "translate(-50%, -50%)",
        maxHeight: "70vh",
      });
      return;
    }

    function updatePosition() {
      const vv = window.visualViewport;
      if (!vv) return;
      const bottomGap = window.innerHeight - (vv.offsetTop + vv.height);
      setPosition({
        top: undefined,
        bottom: `${bottomGap + 8}px`,
        left: `${vv.offsetLeft + vv.width / 2}px`,
        transform: "translateX(-50%)",
        maxHeight: `${vv.height - 16}px`,
      });
      if (scrollRef.current) {
        if (isEditingReply) {
          replyThreadRef.current?.scrollEditIntoView();
        } else if (replyFocused) {
          scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
        }
      }
    }

    updatePosition();
    window.visualViewport?.addEventListener("resize", updatePosition);
    window.visualViewport?.addEventListener("scroll", updatePosition);
    return () => {
      window.visualViewport?.removeEventListener("resize", updatePosition);
      window.visualViewport?.removeEventListener("scroll", updatePosition);
    };
  }, [isEditing, replyFocused, isEditingReply]);

  // When edit mode opens, transfer focus from the hidden keyboard trigger
  // input to the edit box (it grows with its content on its own)
  useEffect(() => {
    if (!isEditing) return;
    const timer = setTimeout(() => {
      textareaRef.current?.focus({ preventScroll: true });
    }, 100);
    return () => clearTimeout(timer);
  }, [isEditing]);

  const isOpen = comments.length > 0;
  const hasMultiple = comments.length > 1;
  const reactionMembers = comment ? reactionGroups[comment.id] : undefined;

  // Reset per-card state when navigating between comments
  useEffect(() => {
    setIsEditing(false);
    clearEdit();
    setConfirmingDelete(false);
    setIsEditingReply(false);
    setIsConfirmingReplyDelete(false);
    clearDraft();
    if (replyTextareaRef.current)
      replyTextareaRef.current.style.height = "auto";
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [currentIndex, comment?.id, clearDraft, clearEdit]);

  // Fix 3: only reset index when which parent comments are shown changes,
  // not when reply data within them changes (e.g. reply added/edited/deleted)
  const commentIds = comments.map((c) => c.id).join(",");
  useEffect(() => {
    setCurrentIndex(0);
  }, [commentIds]);

  // Escape to close
  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [onClose]);

  const handleReplySubmit = async () => {
    if (!comment || !trimmedReplyText || replySubmitting) return;
    setReplySubmitting(true);
    replyAbortRef.current = new AbortController();
    try {
      const res = await fetch("/api/comments/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: replyText,
          mentions: mentionDraft.mentions,
          pieceId,
          riffId,
          clubId,
          parentId: comment.id,
        }),
        signal: replyAbortRef.current.signal,
      });
      if (res.ok) {
        const { comment: created } = await res.json();
        onReplyAdded(comment.id, {
          id: created.id,
          content: created.content,
          mentions: created.mentions,
          authorId: created.authorId,
          createdAt: created.createdAt,
          updatedAt: created.updatedAt,
          author: created.author,
        });
        clearDraft();
        if (replyTextareaRef.current)
          replyTextareaRef.current.style.height = "auto";
      }
    } catch (err) {
      if (err instanceof Error && err.name !== "AbortError") {
        console.error("Error submitting reply:", err);
      }
    } finally {
      setReplySubmitting(false);
    }
  };

  const handleSave = async () => {
    if (!comment) return;
    // Sent untrimmed: mention positions count from the start of this text,
    // and the server trims both together.
    if (!editDraft.text.trim()) return;
    setSaving(true);
    try {
      await onUpdate(comment.id, editDraft.text, editDraft.mentions);
      setIsEditing(false);
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <>
      {/* Hidden input — focused synchronously on edit tap to open iOS keyboard before textarea mounts */}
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

      {/* Backdrop */}
      <div
        onClick={onClose}
        style={{
          position: "fixed",
          inset: 0,
          backgroundColor: "rgba(0,0,0,0.4)",
          zIndex: 900,
        }}
      />

      {/* Modal */}
      <div
        style={{
          position: "fixed",
          top: position.top,
          bottom: position.bottom,
          left: position.left,
          transform: position.transform,
          width: "calc(100vw - 48px)",
          // On a wide screen (the magazine's page-turning view) it stays card-sized
          maxWidth: "480px",
          maxHeight: position.maxHeight,
          backgroundColor: "#FFFFFF",
          border: "2px solid #000000",
          boxShadow: "8px 8px 0px 0px #000000",
          zIndex: 1000,
          display: "flex",
          flexDirection: "column",
        }}
      >
        <div
          style={{
            position: "relative",
            flex: 1,
            minHeight: 0,
            display: "flex",
            flexDirection: "column",
          }}
        >
          <div
            ref={scrollRef}
            onScroll={checkOverflow}
            style={{
              overflowY: "auto",
              padding:
                replyFocused || isEditingReply || !isOverflowing
                  ? "16px"
                  : "16px 16px 64px",
              flex: 1,
              minHeight: 0,
            }}
          >
            {comment && reactionMembers ? (
              <div>
                <ReactionRow
                  // By passage, not the lead reaction's id: taking back the
                  // first reaction hands the lead to the next one, and keying
                  // by id would replay the row's opening motion
                  key={passageKey(
                    comment.selectionStart,
                    comment.selectedText,
                    comment.selectionEnd
                  )}
                  variant="modal"
                  members={reactionMembers}
                  currentUserId={currentUserId}
                  onReact={(emoji) => onReact?.(comment, emoji)}
                  onUnreact={(removeIds, remainingIds) =>
                    onUnreact?.(removeIds, remainingIds)
                  }
                  color={authorColorMap[comment.authorId] ?? "#01EFFC"}
                  quote={comment.selectedText}
                />
                {onShareQuote &&
                  comment.selectedText &&
                  comment.selectedText !== "[Image]" && (
                    <div
                      style={{
                        marginTop: "12px",
                        paddingTop: "10px",
                        borderTop: "1px solid #E6E6E6",
                      }}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          onShareQuote(
                            comment.selectedText,
                            comment.selectionStart != null &&
                              comment.selectionEnd != null
                              ? {
                                  start: comment.selectionStart,
                                  end: comment.selectionEnd,
                                }
                              : null
                          )
                        }
                        style={{
                          background: "none",
                          border: "none",
                          padding: "4px 0",
                          cursor: "pointer",
                          fontFamily: "var(--font-dm-sans)",
                          fontSize: "12px",
                          fontWeight: 500,
                          color: "#000000",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "5px",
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
                    </div>
                  )}
              </div>
            ) : (
              comment && (
                <>
                  {/* Header */}
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      marginBottom: "12px",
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
                        {comment.author.name ||
                          comment.author.username ||
                          "Unknown"}
                      </span>
                      <span
                        style={{
                          fontFamily: "var(--font-dm-sans)",
                          fontSize: "11px",
                          fontWeight: 300,
                          color: "#808080",
                          marginLeft: "8px",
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
                      const isOwn = comment.authorId === currentUserId;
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
                        ...(canQuote && isOwn
                          ? [{ type: "divider" as const }]
                          : []),
                        ...(isOwn
                          ? [
                              {
                                type: "action" as const,
                                label: "Edit",
                                onClick: () => {
                                  keyboardTriggerRef.current?.focus();
                                  editDraft.update({
                                    text: comment.content,
                                    mentions: comment.mentions ?? [],
                                  });
                                  setIsEditing(true);
                                },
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
                      if (menuItems.length === 0 || isEditing) return null;
                      return (
                        <ThreeDotButton
                          variant="light"
                          align="right"
                          size="sm"
                          items={menuItems}
                        />
                      );
                    })()}
                  </div>

                  <p
                    style={{
                      fontFamily: "var(--font-playfair)",
                      fontSize: "13px",
                      color: "#808080",
                      margin: "0 0 8px 0",
                      fontStyle: "italic",
                      borderLeft: `2px solid ${authorColorMap[comment.authorId] ?? "#01EFFC"}`,
                      paddingLeft: "8px",
                      overflowWrap: "break-word",
                    }}
                  >
                    {comment.selectedText}
                  </p>

                  {isEditing ? (
                    <MentionComposer
                      draft={editDraft}
                      pieceId={pieceId}
                      riffId={riffId}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && (e.metaKey || e.ctrlKey))
                          handleSave();
                        if (e.key === "Escape") setIsEditing(false);
                      }}
                      ref={textareaRef}
                      placeholder="Edit comment… Type @ to mention someone"
                      rows={3}
                      style={{
                        width: "100%",
                        resize: "none",
                        overflow: "hidden",
                        border: "1px solid #E6E6E6",
                        padding: "6px 8px",
                        fontFamily: "var(--font-dm-sans)",
                        fontSize: "16px", // must stay 16px — iOS zooms on inputs < 16px
                        lineHeight: 1.6,
                        outline: "none",
                        boxSizing: "border-box",
                      }}
                    />
                  ) : (
                    <p
                      style={{
                        fontFamily: "var(--font-dm-sans)",
                        fontSize: "13px",
                        fontWeight: 300,
                        color: "#000000",
                        margin: 0,
                        lineHeight: 1.6,
                        whiteSpace: "pre-wrap",
                        overflowWrap: "break-word",
                      }}
                    >
                      <CommentText
                        text={comment.content}
                        mentions={comment.mentions}
                      />
                    </p>
                  )}

                  {/* Replies list — compose input is pinned below the scroll area */}
                  {comment.replies.length > 0 && (
                    <div
                      style={{
                        marginTop: "12px",
                        borderTop: "1px solid #E6E6E6",
                        paddingTop: "12px",
                      }}
                    >
                      <ReplyThread
                        ref={replyThreadRef}
                        replies={comment.replies}
                        parentId={comment.id}
                        pieceId={pieceId}
                        riffId={riffId}
                        clubId={clubId}
                        currentUser={currentUser}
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
                        onReplyEditStart={() => setIsEditingReply(true)}
                        onReplyEditEnd={() => setIsEditingReply(false)}
                        onReplyDeleteStart={() =>
                          setIsConfirmingReplyDelete(true)
                        }
                        onReplyDeleteEnd={() =>
                          setIsConfirmingReplyDelete(false)
                        }
                        hideCompose
                        isComposing={!!trimmedReplyText}
                      />
                    </div>
                  )}
                </>
              )
            )}
          </div>

          {/* Fade gradient — only when content overflows and user hasn't scrolled to bottom */}
          {comment &&
            comment.replies.length > 0 &&
            !isEditing &&
            !isEditingReply &&
            !replyFocused &&
            isOverflowing &&
            !isAtBottom && (
              <div
                style={{
                  position: "absolute",
                  bottom: 0,
                  left: 0,
                  right: 0,
                  height: "64px",
                  background:
                    "linear-gradient(to bottom, rgba(255,255,255,0), #FFFFFF)",
                  pointerEvents: "none",
                }}
              />
            )}
        </div>

        {/* Sticky compose — hidden during parent/reply editing or delete confirmation */}
        {comment &&
          !reactionMembers &&
          !isEditing &&
          !isEditingReply &&
          !isConfirmingReplyDelete && (
            <div
              style={{
                padding: "12px 16px",
                borderTop: "1px solid #E6E6E6",
                flexShrink: 0,
                backgroundColor: "#FFFFFF",
              }}
            >
              <div
                style={{
                  display: "flex",
                  gap: "8px",
                  alignItems: "flex-start",
                }}
              >
                <Avatar user={currentUser} size={32} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <MentionComposer
                    draft={mentionDraft}
                    pieceId={pieceId}
                    riffId={riffId}
                    ref={replyTextareaRef}
                    onFocus={() => setReplyFocused(true)}
                    onBlur={() => setReplyFocused(false)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && (e.metaKey || e.ctrlKey))
                        handleReplySubmit();
                    }}
                    placeholder="Reply… Type @ to mention someone"
                    rows={1}
                    style={{
                      width: "100%",
                      resize: "none",
                      overflow: "hidden",
                      border: "2px solid #E6E6E6",
                      padding: "6px 8px",
                      fontFamily: "var(--font-dm-sans)",
                      fontSize: "16px",
                      lineHeight: 1.5,
                      outline: "none",
                      boxSizing: "border-box",
                    }}
                  />
                  {trimmedReplyText && (
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "flex-end",
                        alignItems: "center",
                        gap: "8px",
                        marginTop: "6px",
                      }}
                    >
                      <button
                        onClick={() => {
                          clearDraft();
                          if (replyTextareaRef.current)
                            replyTextareaRef.current.style.height = "auto";
                          onClose();
                        }}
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
                        onClick={handleReplySubmit}
                        disabled={replySubmitting}
                        loading={replySubmitting}
                      >
                        Post
                      </CommentButton>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

        {/* Delete confirmation overlay — covers entire modal, same pattern as CommentSidebar */}
        {confirmingDelete && comment && (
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
                fontSize: "13px",
                fontWeight: 300,
                color: "#000000",
                margin: 0,
                textAlign: "center",
              }}
            >
              Delete this comment?
            </p>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <button
                onClick={() => setConfirmingDelete(false)}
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
              <DestructiveButton
                onClick={async () => {
                  try {
                    const res = await fetch(`/api/comments/${comment.id}`, {
                      method: "DELETE",
                    });
                    if (!res.ok) return;
                  } catch {
                    return;
                  }
                  onDelete(comment.id);
                  onClose();
                }}
              >
                Delete
              </DestructiveButton>
            </div>
          </div>
        )}

        {/* Reply edit strip — replaces compose + pager when editing a reply */}
        {isEditingReply && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "flex-end",
              gap: "8px",
              padding: "12px 16px",
              borderTop: "1px solid #E6E6E6",
              flexShrink: 0,
            }}
          >
            <button
              onClick={() => replyThreadRef.current?.cancelEdit()}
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
            <CommentButton onClick={() => replyThreadRef.current?.saveEdit()}>
              Save
            </CommentButton>
          </div>
        )}

        {/* Bottom strip — Save/Cancel when editing parent, or pager (hidden during reply editing) */}
        {(isEditing || hasMultiple) && !isEditingReply && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: isEditing ? "flex-end" : "space-between",
              gap: "8px",
              padding: "12px 16px",
              borderTop: "1px solid #E6E6E6",
              flexShrink: 0,
            }}
          >
            {isEditing ? (
              <>
                <button
                  onClick={() => setIsEditing(false)}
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
              </>
            ) : (
              <>
                <button
                  onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                  disabled={currentIndex === 0}
                  style={{
                    background: "none",
                    border: "none",
                    cursor: currentIndex === 0 ? "default" : "pointer",
                    fontFamily: "var(--font-dm-sans)",
                    fontSize: "20px",
                    color: currentIndex === 0 ? "#CCCCCC" : "#000000",
                    padding: "4px 8px",
                    lineHeight: 1,
                  }}
                >
                  ‹
                </button>
                <span
                  style={{
                    fontFamily: "var(--font-dm-sans)",
                    fontSize: "12px",
                    fontWeight: 300,
                    color: "#808080",
                  }}
                >
                  {currentIndex + 1} / {comments.length}
                </span>
                <button
                  onClick={() =>
                    setCurrentIndex((i) => Math.min(comments.length - 1, i + 1))
                  }
                  disabled={currentIndex === comments.length - 1}
                  style={{
                    background: "none",
                    border: "none",
                    cursor:
                      currentIndex === comments.length - 1
                        ? "default"
                        : "pointer",
                    fontFamily: "var(--font-dm-sans)",
                    fontSize: "20px",
                    color:
                      currentIndex === comments.length - 1
                        ? "#CCCCCC"
                        : "#000000",
                    padding: "4px 8px",
                    lineHeight: 1,
                  }}
                >
                  ›
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </>
  );
}
