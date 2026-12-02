"use client";

import CommentText from "@/components/read/CommentText";
import type { Mention } from "@/lib/comment-mentions";

import MentionComposer, {
  useMentionDraft,
} from "@/components/read/MentionComposer";

import {
  useState,
  useRef,
  useEffect,
  forwardRef,
  useImperativeHandle,
} from "react";
import Avatar from "@/components/shared/Avatar";
import CommentButton from "./CommentButton";
import DestructiveButton from "@/components/DestructiveButton";
import ThreeDotButton from "@/components/shared/ThreeDotButton";
import { timeAgo } from "@/lib/timeAgo";
import { CommentAuthor } from "@/types";
import { useIsMobile } from "@/hooks/useMediaQuery";

export interface ReplyData {
  id: string;
  content: string;
  mentions?: Mention[];
  authorId: string;
  createdAt: string;
  updatedAt: string;
  author: CommentAuthor;
}

// Exposed via forwardRef so CommentModal's strip can trigger save/cancel
export interface ReplyThreadHandle {
  saveEdit: () => void;
  cancelEdit: () => void;
  scrollEditIntoView: () => void;
}

interface ReplyThreadProps {
  replies: ReplyData[];
  parentId: string;
  pieceId: string;
  riffId: string | null;
  clubId: string | null;
  currentUser: CommentAuthor;
  onReplyAdded: (reply: ReplyData) => void;
  onReplyUpdated?: (
    replyId: string,
    newContent: string,
    mentions: Mention[]
  ) => void;
  onReplyDeleted?: (replyId: string) => void;
  onReplyEditStart?: () => void;
  onReplyEditEnd?: () => void;
  onReplyDeleteStart?: () => void;
  onReplyDeleteEnd?: () => void;
  onCancel?: () => void;
  hideCompose?: boolean;
  isComposing?: boolean;
}

const ReplyThread = forwardRef<ReplyThreadHandle, ReplyThreadProps>(
  function ReplyThread(
    {
      replies,
      parentId,
      pieceId,
      riffId,
      clubId,
      currentUser,
      onReplyAdded,
      onReplyUpdated,
      onReplyDeleted,
      onReplyEditStart,
      onReplyEditEnd,
      onReplyDeleteStart,
      onReplyDeleteEnd,
      onCancel,
      hideCompose = false,
      isComposing = false,
    },
    ref
  ) {
    const mentionDraft = useMentionDraft();
    const { text } = mentionDraft;
    const [submitting, setSubmitting] = useState(false);
    const [hoveredReplyId, setHoveredReplyId] = useState<string | null>(null);
    const [editingReplyId, setEditingReplyId] = useState<string | null>(null);
    const editDraft = useMentionDraft();
    const [saving, setSaving] = useState(false);
    const [confirmingDeleteId, setConfirmingDeleteId] = useState<string | null>(
      null
    );
    const [deleting, setDeleting] = useState(false);
    const [replyThreeDotOpenUp, setReplyThreeDotOpenUp] = useState(false);
    const abortRef = useRef<AbortController | null>(null);
    const textareaRef = useRef<HTMLElement>(null);
    const editTextareaRef = useRef<HTMLElement>(null);
    const isMobile = useIsMobile();
    const textareaFontSize = isMobile ? "16px" : "13px";
    const trimmedText = text.trim();

    // Refs always mirror the latest values — updated during render so
    // useImperativeHandle's stable closures can read current state without
    // being recreated on every render.
    const editingReplyIdRef = useRef<string | null>(null);
    const editDraftRef = useRef({ text: "", mentions: [] as Mention[] });
    const onReplyUpdatedRef = useRef(onReplyUpdated);
    const onReplyEditEndRef = useRef(onReplyEditEnd);
    editingReplyIdRef.current = editingReplyId;
    editDraftRef.current = {
      text: editDraft.text,
      mentions: editDraft.mentions,
    };
    onReplyUpdatedRef.current = onReplyUpdated;
    onReplyEditEndRef.current = onReplyEditEnd;

    useEffect(() => {
      return () => abortRef.current?.abort();
    }, []);

    // Focus the edit box when it opens. The composer grows with its content
    // and starts with the cursor after the last word.
    useEffect(() => {
      if (!editingReplyId) return;
      requestAnimationFrame(() => editTextareaRef.current?.focus());
    }, [editingReplyId]);

    const clearEditingReply = () => {
      setEditingReplyId(null);
      onReplyEditEndRef.current?.();
    };

    // Async save used both inline (Cmd+Enter / Save button) and imperatively
    // from CommentModal's strip. Uses refs so the imperative version is never stale.
    const doSaveById = async () => {
      const id = editingReplyIdRef.current;
      // Sent untrimmed: mention positions count from the start of this text,
      // and the server trims both together.
      const { text: content, mentions } = editDraftRef.current;
      if (!id || !content.trim()) return;
      setSaving(true);
      try {
        const res = await fetch(`/api/comments/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content, mentions }),
        });
        if (res.ok) {
          // The server's copy: trimmed, and without any mention it refused.
          const { comment } = await res.json();
          onReplyUpdatedRef.current?.(
            id,
            comment.content,
            comment.mentions ?? []
          );
          setEditingReplyId(null);
          onReplyEditEndRef.current?.();
        }
      } catch (err) {
        console.error("Error updating reply:", err);
      } finally {
        setSaving(false);
      }
    };

    // Expose save/cancel to CommentModal so the pinned strip can trigger them
    useImperativeHandle(
      ref,
      () => ({
        saveEdit: doSaveById,
        cancelEdit: clearEditingReply,
        scrollEditIntoView: () => {
          editTextareaRef.current?.scrollIntoView({
            block: "start",
            behavior: "instant",
          });
        },
      }),
      []
      // Empty deps intentional — closures use refs which are always current
    );

    const handleDeleteReply = async (replyId: string) => {
      setDeleting(true);
      try {
        const res = await fetch(`/api/comments/${replyId}`, {
          method: "DELETE",
        });
        if (res.ok) {
          onReplyDeleted?.(replyId);
        }
        setConfirmingDeleteId(null);
        onReplyDeleteEnd?.();
      } catch (err) {
        console.error("Error deleting reply:", err);
        setConfirmingDeleteId(null);
        onReplyDeleteEnd?.();
      } finally {
        setDeleting(false);
      }
    };

    const handleSubmit = async () => {
      if (!trimmedText || submitting) return;
      setSubmitting(true);
      abortRef.current = new AbortController();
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
            parentId,
          }),
          signal: abortRef.current.signal,
        });
        if (res.ok) {
          const { comment } = await res.json();
          onReplyAdded({
            id: comment.id,
            content: comment.content,
            mentions: comment.mentions,
            authorId: comment.authorId,
            createdAt: comment.createdAt,
            updatedAt: comment.updatedAt,
            author: comment.author,
          });
          mentionDraft.clear();
          if (textareaRef.current) {
            textareaRef.current.style.height = "auto";
          }
        }
      } catch (err) {
        if (err instanceof Error && err.name !== "AbortError") {
          console.error("Error submitting reply:", err);
        }
      } finally {
        setSubmitting(false);
      }
    };

    // When hideCompose=true (modal context), Save/Cancel live in the modal's
    // pinned strip instead of inline — so we don't render them here.
    const showInlineSaveCancel = !hideCompose;

    return (
      <div>
        {replies
          .filter(
            (reply) =>
              !hideCompose || !editingReplyId || reply.id === editingReplyId
          )
          .map((reply) => {
            const isOwn = reply.authorId === currentUser.id;
            const isEditing = editingReplyId === reply.id;
            return (
              <div
                key={reply.id}
                data-reply-id={reply.id}
                onMouseEnter={() => setHoveredReplyId(reply.id)}
                onMouseLeave={() => setHoveredReplyId(null)}
                style={{ display: "flex", gap: "8px", marginBottom: "12px" }}
              >
                <Avatar user={reply.author} size={32} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "6px",
                      marginBottom: "8px",
                    }}
                  >
                    <span
                      style={{
                        fontFamily: "var(--font-dm-sans)",
                        fontSize: "13px",
                        fontWeight: 500,
                        color: "#000000",
                      }}
                    >
                      {reply.author.name || reply.author.username || "Unknown"}
                    </span>
                    <span
                      style={{
                        fontFamily: "var(--font-dm-sans)",
                        fontSize: "11px",
                        fontWeight: 300,
                        color: "#808080",
                      }}
                    >
                      {timeAgo(reply.createdAt)}
                    </span>
                    {isOwn &&
                      !isEditing &&
                      !trimmedText &&
                      !isComposing &&
                      confirmingDeleteId !== reply.id &&
                      (hoveredReplyId === reply.id || isMobile) && (
                        <div
                          style={{ marginLeft: "auto" }}
                          onPointerDown={(e) => {
                            const el = e.currentTarget;
                            const rect = el.getBoundingClientRect();
                            let parent = el.parentElement;
                            while (parent) {
                              const { overflowY } = getComputedStyle(parent);
                              if (
                                overflowY === "auto" ||
                                overflowY === "scroll"
                              )
                                break;
                              parent = parent.parentElement;
                            }
                            const containerBottom =
                              parent?.getBoundingClientRect().bottom ??
                              window.innerHeight;
                            setReplyThreeDotOpenUp(
                              containerBottom - rect.bottom < 100
                            );
                          }}
                        >
                          <ThreeDotButton
                            variant="light"
                            align="right"
                            size="sm"
                            openUp={replyThreeDotOpenUp}
                            items={[
                              {
                                type: "action",
                                label: "Edit",
                                onClick: () => {
                                  setConfirmingDeleteId(null);
                                  editDraft.update({
                                    text: reply.content,
                                    mentions: reply.mentions ?? [],
                                  });
                                  setEditingReplyId(reply.id);
                                  onReplyEditStart?.();
                                },
                              },
                              {
                                type: "action",
                                label: "Delete",
                                color: "#DC2626",
                                onClick: () => {
                                  setConfirmingDeleteId(reply.id);
                                  onReplyDeleteStart?.();
                                },
                              },
                            ]}
                          />
                        </div>
                      )}
                  </div>

                  {confirmingDeleteId === reply.id ? (
                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: "8px",
                      }}
                    >
                      <span
                        style={{
                          fontFamily: "var(--font-dm-sans)",
                          fontSize: "13px",
                          fontWeight: 300,
                          color: "#000000",
                        }}
                      >
                        Delete this reply?
                      </span>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "8px",
                        }}
                      >
                        <button
                          onClick={() => {
                            setConfirmingDeleteId(null);
                            onReplyDeleteEnd?.();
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
                        <DestructiveButton
                          loading={deleting}
                          onClick={() => handleDeleteReply(reply.id)}
                        >
                          {deleting ? "Deleting..." : "Delete"}
                        </DestructiveButton>
                      </div>
                    </div>
                  ) : isEditing ? (
                    <>
                      <MentionComposer
                        draft={editDraft}
                        pieceId={pieceId}
                        riffId={riffId}
                        ref={editTextareaRef}
                        onClick={(e) => e.stopPropagation()}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && (e.metaKey || e.ctrlKey))
                            doSaveById();
                          if (e.key === "Escape") clearEditingReply();
                        }}
                        placeholder="Edit reply… Type @ to mention someone"
                        rows={1}
                        style={{
                          width: "100%",
                          resize: "none",
                          overflow: "hidden",
                          border: "1px solid #E6E6E6",
                          padding: "6px 8px",
                          fontFamily: "var(--font-dm-sans)",
                          fontSize: textareaFontSize,
                          lineHeight: 1.5,
                          outline: "none",
                          boxSizing: "border-box",
                        }}
                      />
                      {showInlineSaveCancel && (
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
                            onClick={() => clearEditingReply()}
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
                            onClick={() => doSaveById()}
                            disabled={saving || !editDraft.text.trim()}
                            loading={saving}
                          >
                            Save
                          </CommentButton>
                        </div>
                      )}
                    </>
                  ) : (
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
                      <CommentText
                        text={reply.content}
                        mentions={reply.mentions}
                      />
                    </p>
                  )}
                </div>
              </div>
            );
          })}

        {!hideCompose && !editingReplyId && !confirmingDeleteId && (
          <div
            style={{ display: "flex", gap: "8px", alignItems: "flex-start" }}
          >
            <Avatar user={currentUser} size={32} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <MentionComposer
                draft={mentionDraft}
                pieceId={pieceId}
                riffId={riffId}
                ref={textareaRef}
                onClick={(e) => e.stopPropagation()}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.metaKey || e.ctrlKey))
                    handleSubmit();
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
                  fontSize: textareaFontSize,
                  lineHeight: 1.5,
                  outline: "none",
                  boxSizing: "border-box",
                }}
              />
              {trimmedText && (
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
                    onClick={(e) => {
                      e.stopPropagation();
                      onCancel?.();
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
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSubmit();
                    }}
                    disabled={submitting}
                    loading={submitting}
                  >
                    Post
                  </CommentButton>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }
);

export default ReplyThread;
