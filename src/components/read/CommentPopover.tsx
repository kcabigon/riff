"use client";

import type { Mention } from "@/lib/comment-mentions";

import MentionComposer, {
  useMentionDraft,
} from "@/components/read/MentionComposer";

import { useState, useRef, useEffect } from "react";
import CommentButton from "./CommentButton";
import ReactionPicker from "./ReactionPicker";

interface PendingSelection {
  text: string;
  start: number;
  end: number;
  rect: DOMRect;
}

interface CommentAuthor {
  id: string;
  name: string | null;
  username: string | null;
  avatarUrl: string | null;
}

interface NewComment {
  id: string;
  content: string;
  mentions?: Mention[];
  pieceId: string;
  riffId: string | null;
  clubId: string | null;
  selectionStart: number;
  selectionEnd: number;
  selectedText: string;
  authorId: string;
  createdAt: string;
  updatedAt: string;
  author: CommentAuthor;
}

interface CommentPopoverProps {
  selection: PendingSelection;
  currentUser: CommentAuthor;
  pieceId: string;
  riffId: string | null;
  clubId: string | null;
  onSubmit: (comment: NewComment) => void;
  // Reactions save in the background (see useCommentReactions), so the box
  // closes on tap instead of waiting for the save
  onReact: (emoji: string) => void;
  onQuoteCard?: () => void;
  onClose: () => void;
}

function initials(user: CommentAuthor): string {
  if (user.name) return user.name[0].toUpperCase();
  if (user.username) return user.username[0].toUpperCase();
  return "?";
}

export default function CommentPopover({
  selection,
  currentUser,
  pieceId,
  riffId,
  clubId,
  onSubmit,
  onReact,
  onQuoteCard,
  onClose,
}: CommentPopoverProps) {
  const mentionDraft = useMentionDraft();
  const { text } = mentionDraft;
  const [submitting, setSubmitting] = useState(false);
  const textareaRef = useRef<HTMLElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const isMobile = typeof window !== "undefined" && window.innerWidth < 768;

  useEffect(() => {
    // Delay focus to let positioning settle, and prevent scroll jump
    setTimeout(() => {
      textareaRef.current?.focus({ preventScroll: true });
    }, 100);
  }, []);

  // Click-outside to dismiss
  useEffect(() => {
    function handlePointerDown(e: PointerEvent) {
      const target = e.target as Node | null;
      const targetEl =
        target instanceof Element ? target : target?.parentElement;
      if (targetEl?.closest("[data-mention-menu]")) {
        return;
      }
      if (popoverRef.current && !popoverRef.current.contains(target)) {
        onClose();
      }
    }
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [onClose]);

  const hasText = text.trim().length > 0;

  const handleSubmit = async () => {
    const content = text.trim();
    if (!content || submitting) return;
    setSubmitting(true);

    try {
      const res = await fetch("/api/comments/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: text,
          mentions: mentionDraft.mentions,
          pieceId,
          riffId,
          clubId,
          selectionStart: selection.start,
          selectionEnd: selection.end,
          selectedText: selection.text,
        }),
      });

      if (res.ok) {
        const { comment } = await res.json();
        onSubmit(comment);
        onClose();
      }
    } catch (err) {
      console.error("Error submitting comment:", err);
    } finally {
      setSubmitting(false);
    }
  };

  // Desktop: no positioning (parent sidebar handles it)
  // Mobile: bottom sheet
  const style: React.CSSProperties = isMobile
    ? {
        position: "fixed",
        bottom: 0,
        left: 0,
        right: 0,
        zIndex: 1000,
        backgroundColor: "#FFFFFF",
        border: "2px solid #000000",
        boxShadow: "4px 4px 0 #000",
        padding: "12px",
      }
    : {
        backgroundColor: "#FFFFFF",
        border: "2px solid #000000",
        boxShadow: "4px 4px 0 #000",
        padding: "12px",
      };

  return (
    <div ref={popoverRef} style={style}>
      {/* Input row */}
      <div style={{ display: "flex", gap: "8px", alignItems: "flex-start" }}>
        {/* Avatar */}
        <div
          style={{
            width: "28px",
            height: "28px",
            borderRadius: "50%",
            backgroundColor: "#01EFFC",
            border: "1px solid #000",
            flexShrink: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontFamily: "var(--font-dm-sans)",
            fontSize: "12px",
            fontWeight: 700,
            overflow: "hidden",
          }}
        >
          {currentUser.avatarUrl ? (
            <img
              src={currentUser.avatarUrl}
              alt=""
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
            />
          ) : (
            initials(currentUser)
          )}
        </div>

        {/* Textarea */}
        <MentionComposer
          draft={mentionDraft}
          pieceId={pieceId}
          riffId={riffId}
          ref={textareaRef}
          placeholder="Write a comment… Type @ to mention someone"
          rows={3}
          style={{
            flex: 1,
            resize: "none",
            overflow: "hidden",
            border: "1px solid #E6E6E6",
            padding: "6px 8px",
            fontFamily: "var(--font-dm-sans)",
            fontSize: "14px",
            lineHeight: 1.5,
            outline: "none",
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
              handleSubmit();
            }
            if (e.key === "Escape") {
              onClose();
            }
          }}
        />
      </div>

      {/* Actions row */}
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
          onClick={onClose}
          style={{
            background: "none",
            border: "none",
            cursor: "pointer",
            fontFamily: "var(--font-dm-sans)",
            fontSize: "13px",
            color: "#808080",
            padding: "4px 8px",
          }}
        >
          Cancel
        </button>
        {hasText ? (
          <span className="comment-action-fade" style={{ display: "flex" }}>
            <CommentButton onClick={handleSubmit} loading={submitting}>
              Post
            </CommentButton>
          </span>
        ) : (
          <ReactionPicker
            onPick={(emoji) => {
              onReact(emoji);
              onClose();
            }}
            disabled={submitting}
          />
        )}
      </div>

      {onQuoteCard && selection.text && selection.text !== "[Image]" && (
        <div
          style={{
            marginTop: "8px",
            paddingTop: "8px",
            borderTop: "1px solid #E6E6E6",
            display: "flex",
            justifyContent: "flex-start",
          }}
        >
          <button
            type="button"
            onClick={onQuoteCard}
            style={{
              background: "none",
              border: "none",
              cursor: "pointer",
              fontFamily: "var(--font-dm-sans)",
              fontSize: "12px",
              fontWeight: 500,
              color: "#000000",
              padding: "2px 0",
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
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
            Share as quote card
          </button>
        </div>
      )}
    </div>
  );
}
