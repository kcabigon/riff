"use client";

import CommentText from "@/components/read/CommentText";
import type { Mention } from "@/lib/comment-mentions";

import MentionComposer, {
  useMentionDraft,
} from "@/components/read/MentionComposer";

import { useState, useEffect, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import Avatar from "@/components/shared/Avatar";
import AvatarStack from "@/components/shared/AvatarStack";
import CommentButton from "@/components/read/CommentButton";
import { relativeTime } from "@/lib/timeAgo";
import {
  groupReactions,
  isReaction,
  reactorNames,
  summarizeReactions,
} from "@/lib/reactions";
import { useIsMobile } from "@/hooks/useMediaQuery";

interface ReadPiece {
  id: string;
  title: string;
  coverImage: string | null;
}

interface FeedReply {
  id: string;
  content: string;
  mentions?: Mention[];
  createdAt: string;
  author: { id: string; name: string | null; avatarUrl: string | null };
}

interface FeedComment {
  id: string;
  content: string;
  mentions?: Mention[];
  createdAt: string;
  selectedText: string | null;
  selectionStart: number | null;
  selectionEnd?: number | null;
  isNew: boolean;
  isOwnPiece: boolean;
  author: { id: string; name: string | null; avatarUrl: string | null };
  piece: { id: string; title: string | null };
  replies: FeedReply[];
}

interface CurrentUser {
  id: string;
  name: string | null;
  username?: string | null;
  avatarUrl: string | null;
}

// One card in the feed: a comment, or every reaction left on one passage.
// `reactions` is set (earliest first) only when a passage has two or more.
interface FeedItem {
  comment: FeedComment;
  reactions?: FeedComment[];
}

// The most reactors a grouped card shows as avatars; the names list everyone
const MAX_REACTOR_AVATARS = 3;

function itemActivity(item: FeedItem): number {
  if (!item.reactions) return latestActivity(item.comment);
  return Math.max(
    ...item.reactions.map((r) => new Date(r.createdAt).getTime())
  );
}

// Folds the reactions on one passage into a single card, the way the read page
// shows them as one sticker. The card sits where the newest of them would.
// Grouped per piece: two pieces can share a passage position and wording.
function toFeedItems(comments: FeedComment[]): FeedItem[] {
  const byPiece = new Map<string, FeedComment[]>();
  for (const c of comments) {
    const list = byPiece.get(c.piece.id) ?? [];
    list.push(c);
    byPiece.set(c.piece.id, list);
  }

  const grouped = new Map<string, FeedComment[]>();
  const folded = new Set<string>();
  for (const list of byPiece.values()) {
    // Only reactions that still know where they sit. Editing a piece clears
    // the position of a comment whose quote no longer appears exactly once,
    // so two reactions on separate "Again."s would otherwise look like one
    // passage. Those stay as their own cards.
    const { groups } = groupReactions(
      list
        .filter((c) => c.selectionStart !== null)
        .map((c) => ({
          ...c,
          selectedText: c.selectedText ?? "",
          selectionEnd: c.selectionEnd ?? null,
        }))
    );
    for (const [leadId, members] of Object.entries(groups)) {
      if (members.length < 2) continue;
      grouped.set(
        leadId,
        members.map((m) => list.find((c) => c.id === m.id)!)
      );
      for (const m of members.slice(1)) folded.add(m.id);
    }
  }

  return comments
    .filter((c) => !folded.has(c.id))
    .map((c) => ({ comment: c, reactions: grouped.get(c.id) }))
    .sort((a, b) => itemActivity(b) - itemActivity(a));
}

function latestActivity(comment: FeedComment): number {
  const base = new Date(comment.createdAt).getTime();
  if (comment.replies.length === 0) return base;
  return Math.max(
    base,
    new Date(comment.replies[comment.replies.length - 1].createdAt).getTime()
  );
}

export default function ActivityFeed({
  riffId,
  clubId,
  currentUser,
  readPieces = [],
  onMarkPieceRead,
  markAllReadSignal = 0,
}: {
  riffId: string;
  clubId: string | null; // null for clubless (open) riffs
  currentUser: CurrentUser | null | undefined;
  readPieces?: ReadPiece[];
  onMarkPieceRead?: (pieceId: string) => void;
  markAllReadSignal?: number;
}) {
  const router = useRouter();
  const isMobile = useIsMobile();
  const [comments, setComments] = useState<FeedComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState(false);
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const mentionDraft = useMentionDraft();
  const { text: replyText } = mentionDraft;
  const [replyError, setReplyError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const textareaRef = useRef<HTMLElement>(null);

  useEffect(() => {
    fetch(`/api/riffs/${riffId}/comments`)
      .then((r) => {
        if (!r.ok) {
          setFetchError(true);
          setLoading(false);
          return null;
        }
        return r.json();
      })
      .then((data) => {
        if (!data) return;
        setComments(data.comments ?? []);
        setLoading(false);
      })
      .catch(() => {
        setFetchError(true);
        setLoading(false);
      });
  }, [riffId]);

  // Focus textarea when reply box opens
  useEffect(() => {
    if (replyingTo && textareaRef.current) {
      textareaRef.current.focus();
    }
  }, [replyingTo]);

  // Bulk "Mark all read" was clicked in the parent — clear every comment's
  // green "new" indicator locally so it doesn't linger until a page refresh.
  // 0 is the initial/unset value, so this only fires on an actual click.
  useEffect(() => {
    if (!markAllReadSignal) return;
    setComments((prev) => prev.map((c) => ({ ...c, isNew: false })));
  }, [markAllReadSignal]);

  const openReply = (comment: FeedComment) => {
    if (replyingTo === comment.id) return;
    // Own-piece comments never show a "new" indicator anywhere (the grid
    // badge and the feed's own dot/border both stay yellow regardless of
    // recency), so there's nothing for a real PieceRead row to unlock here
    // — creating one would just let a later comment silently flip
    // hasUnreadComments true with no visible new-comment marker to explain
    // why "Mark all read" showed up.
    if (!comment.isOwnPiece) onMarkPieceRead?.(comment.piece.id);
    setComments((prev) =>
      prev.map((c) =>
        c.piece.id === comment.piece.id ? { ...c, isNew: false } : c
      )
    );
    // Reactions take no replies, same as on the read page: clicking one
    // still marks it seen, but opens no reply box
    if (isReaction(comment.content)) return;
    setReplyingTo(comment.id);
    mentionDraft.clear();
  };

  const closeReply = () => {
    setReplyingTo(null);
    mentionDraft.clear();
    setReplyError(null);
  };

  const handleSubmitReply = async (comment: FeedComment) => {
    const trimmed = replyText.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/comments/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: replyText,
          mentions: mentionDraft.mentions,
          pieceId: comment.piece.id,
          riffId,
          clubId,
          parentId: comment.id,
        }),
      });
      if (res.ok) {
        const { comment: newReply } = await res.json();
        const reply: FeedReply = {
          id: newReply.id,
          content: newReply.content,
          mentions: newReply.mentions,
          createdAt: newReply.createdAt,
          author: newReply.author,
        };
        setComments((prev) => {
          const updated = prev.map((c) =>
            c.id === comment.id ? { ...c, replies: [...c.replies, reply] } : c
          );
          // Keep in sync with the server sort in /api/riffs/[id]/comments
          return [...updated].sort(
            (a, b) => latestActivity(b) - latestActivity(a)
          );
        });
        closeReply();
      } else {
        setReplyError("Failed to post — please try again.");
      }
    } catch {
      setReplyError("Failed to post — please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const items = useMemo(() => toFeedItems(comments), [comments]);
  const viewerId = currentUser?.id ?? "";

  const subLabel =
    !loading && !fetchError && comments.length === 0
      ? readPieces.length === 0
        ? "Read pieces and add to the conversation."
        : "No comments on pieces you've read. Add to the conversation."
      : "Comment activity on pieces you've read";

  return (
    <div>
      <p
        style={{
          fontFamily: "var(--font-dm-sans)",
          fontSize: "14px",
          fontWeight: 300,
          color: "#808080",
          margin: "0 0 16px",
        }}
      >
        {subLabel}
      </p>

      {/* Loading skeleton */}
      {loading && (
        <div style={{ display: "flex", flexDirection: "column", gap: "0" }}>
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              style={{
                padding: "20px 0",
                borderBottom: "1px solid #E6E6E6",
                display: "flex",
                flexDirection: "column",
                gap: "8px",
              }}
            >
              <div
                style={{
                  width: "120px",
                  height: "12px",
                  backgroundColor: "#E6E6E6",
                  borderRadius: 0,
                }}
              />
              <div
                style={{
                  width: "80%",
                  height: "12px",
                  backgroundColor: "#F5F5F5",
                  borderRadius: 0,
                }}
              />
              <div
                style={{
                  width: "60%",
                  height: "12px",
                  backgroundColor: "#F5F5F5",
                  borderRadius: 0,
                }}
              />
            </div>
          ))}
        </div>
      )}

      {/* Error state */}
      {!loading && fetchError && (
        <p
          style={{
            fontFamily: "var(--font-dm-sans)",
            fontSize: "14px",
            fontWeight: 300,
            color: "#808080",
            margin: 0,
          }}
        >
          Couldn&apos;t load comments — please refresh and try again.
        </p>
      )}

      {/* Comment list */}
      {!loading && comments.length > 0 && (
        <>
          {items.map((item, i) => {
            const { comment, reactions } = item;
            const firstName = comment.author.name?.split(" ")[0] ?? "Someone";
            const pieceTitle = comment.piece.title || "Untitled";
            const isReplying = replyingTo === comment.id;
            const { isOwnPiece } = comment;
            const isNew = reactions
              ? reactions.some((r) => r.isNew)
              : comment.isNew;
            // For a grouped card: one entry per emoji, and everyone who
            // reacted for the avatars and the names
            const summaries = reactions
              ? summarizeReactions(
                  reactions.map((r) => ({
                    id: r.id,
                    content: r.content,
                    authorId: r.author.id,
                    author: { ...r.author, username: null },
                  })),
                  viewerId
                )
              : [];
            const reactors = reactions
              ? reactions
                  .map((r) => ({ ...r.author, username: null }))
                  .filter(
                    (a, idx, all) => all.findIndex((b) => b.id === a.id) === idx
                  )
                  // The viewer first, matching the "You, …" in the names
                  .sort(
                    (a, b) =>
                      Number(b.id === viewerId) - Number(a.id === viewerId)
                  )
              : [];
            const dotColor = isNew ? "#00FF66" : isOwnPiece ? "#EECF01" : null;
            const borderColor = isNew
              ? "#00FF66"
              : isOwnPiece
                ? "#EECF01"
                : "#E6E6E6";

            return (
              <div
                key={comment.id}
                onClick={() => openReply(comment)}
                style={{
                  paddingTop: i === 0 ? "0" : "20px",
                  paddingBottom: "20px",
                  borderBottom: "1px solid #E6E6E6",
                  // A reaction opens no reply box, so nothing to point at
                  cursor: isReaction(comment.content) ? "default" : "pointer",
                }}
              >
                {/* Author row */}
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    marginBottom: "10px",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      // Lets a long list of reactors wrap, not push the time out
                      minWidth: 0,
                    }}
                  >
                    {reactions ? (
                      <AvatarStack
                        users={reactors.slice(0, MAX_REACTOR_AVATARS)}
                        size={32}
                        style={{ flexShrink: 0 }}
                      />
                    ) : (
                      <Avatar
                        user={{
                          id: comment.author.id,
                          name: comment.author.name,
                          username: null,
                          avatarUrl: comment.author.avatarUrl,
                        }}
                        size={32}
                        borderColor="#000000"
                      />
                    )}
                    <span
                      style={{
                        fontFamily: "var(--font-dm-sans)",
                        fontSize: "14px",
                        fontWeight: 500,
                        color: "#000000",
                      }}
                    >
                      {reactions ? reactorNames(reactors, viewerId) : firstName}
                    </span>
                    {dotColor && (
                      <span
                        style={{
                          width: "8px",
                          height: "8px",
                          borderRadius: "50%",
                          backgroundColor: dotColor,
                          display: "inline-block",
                          flexShrink: 0,
                        }}
                      />
                    )}
                  </div>
                  <span
                    style={{
                      fontFamily: "var(--font-dm-sans)",
                      fontSize: "12px",
                      fontWeight: 300,
                      color: "#808080",
                      flexShrink: 0,
                      marginLeft: "8px",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {relativeTime(
                      reactions
                        ? new Date(itemActivity(item)).toISOString()
                        : comment.createdAt
                    )}
                  </span>
                </div>

                {/* Context block — piece title + optional quoted passage */}
                <div
                  style={{
                    borderLeft: `2px solid ${borderColor}`,
                    paddingLeft: "12px",
                    marginBottom: "10px",
                    display: "flex",
                    flexDirection: "column",
                    gap: "4px",
                  }}
                >
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      router.push(`/read/${comment.piece.id}?riff=${riffId}`);
                    }}
                    style={{
                      background: "none",
                      border: "none",
                      padding: 0,
                      cursor: "pointer",
                      textAlign: "left",
                      fontFamily: "var(--font-dm-serif-text)",
                      fontSize: "16px",
                      fontWeight: 400,
                      color: "#000000",
                      textDecoration: "underline",
                      textUnderlineOffset: "2px",
                    }}
                  >
                    {pieceTitle}
                  </button>
                  {comment.selectedText && (
                    <p
                      style={{
                        fontFamily: "var(--font-dm-sans)",
                        fontSize: "14px",
                        fontWeight: 300,
                        fontStyle: "italic",
                        color: "#808080",
                        margin: 0,
                        lineHeight: 1.5,
                      }}
                    >
                      &ldquo;{comment.selectedText}&rdquo;
                    </p>
                  )}
                </div>

                {/* Comment text, or the passage's reactions on one line */}
                {reactions ? (
                  <div
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      alignItems: "baseline",
                      columnGap: "16px",
                      rowGap: "4px",
                    }}
                  >
                    {summaries.map((s) => (
                      <span
                        key={s.emoji}
                        style={{
                          display: "inline-flex",
                          alignItems: "baseline",
                          gap: "8px",
                        }}
                      >
                        <span
                          style={{
                            fontSize: "14px",
                            lineHeight: 1.6,
                            whiteSpace: "nowrap",
                          }}
                        >
                          {s.emoji}
                        </span>
                        {/* With one emoji, or one person, the names above
                            already say who */}
                        {summaries.length > 1 && reactors.length > 1 && (
                          <span
                            style={{
                              fontFamily: "var(--font-dm-sans)",
                              fontSize: "12px",
                              fontWeight: 300,
                              color: "#808080",
                            }}
                          >
                            {reactorNames(s.authors, viewerId)}
                          </span>
                        )}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p
                    style={{
                      fontFamily: "var(--font-dm-sans)",
                      fontSize: "14px",
                      fontWeight: 300,
                      color: "#000000",
                      margin: "0 0 0 0",
                      lineHeight: 1.6,
                      whiteSpace: "pre-wrap",
                      wordBreak: "break-word",
                    }}
                  >
                    <CommentText
                      text={comment.content}
                      mentions={comment.mentions}
                    />
                  </p>
                )}

                {/* Threaded replies */}
                {comment.replies.length > 0 && (
                  <div
                    style={{
                      marginTop: "12px",
                      marginLeft: "16px",
                      borderLeft: `2px solid ${borderColor}`,
                      paddingLeft: "12px",
                      display: "flex",
                      flexDirection: "column",
                      gap: "12px",
                    }}
                  >
                    {comment.replies.map((reply) => {
                      const replyFirst =
                        reply.author.name?.split(" ")[0] ?? "Someone";
                      return (
                        <div key={reply.id}>
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              marginBottom: "6px",
                            }}
                          >
                            <div
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: "6px",
                              }}
                            >
                              <Avatar
                                user={{
                                  id: reply.author.id,
                                  name: reply.author.name,
                                  username: null,
                                  avatarUrl: reply.author.avatarUrl,
                                }}
                                size={24}
                                borderColor="#000000"
                              />
                              <span
                                style={{
                                  fontFamily: "var(--font-dm-sans)",
                                  fontSize: "14px",
                                  fontWeight: 500,
                                  color: "#000000",
                                }}
                              >
                                {replyFirst}
                              </span>
                            </div>
                            <span
                              style={{
                                fontFamily: "var(--font-dm-sans)",
                                fontSize: "12px",
                                fontWeight: 300,
                                color: "#808080",
                              }}
                            >
                              {relativeTime(reply.createdAt)}
                            </span>
                          </div>
                          <p
                            style={{
                              fontFamily: "var(--font-dm-sans)",
                              fontSize: "14px",
                              fontWeight: 300,
                              color: "#000000",
                              margin: 0,
                              lineHeight: 1.6,
                              whiteSpace: "pre-wrap",
                              wordBreak: "break-word",
                            }}
                          >
                            <CommentText
                              text={reply.content}
                              mentions={reply.mentions}
                            />
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Inline reply compose */}
                {isReplying && currentUser && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    style={{
                      marginTop: "16px",
                      display: "flex",
                      gap: "8px",
                      alignItems: "flex-start",
                    }}
                  >
                    <Avatar
                      user={{
                        id: currentUser.id,
                        name: currentUser.name,
                        username: currentUser.username ?? null,
                        avatarUrl: currentUser.avatarUrl,
                      }}
                      size={32}
                      borderColor="#000000"
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <MentionComposer
                        draft={mentionDraft}
                        pieceId={comment.piece.id}
                        riffId={riffId}
                        ref={textareaRef}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && (e.metaKey || e.ctrlKey))
                            handleSubmitReply(comment);
                          if (e.key === "Escape") closeReply();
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
                          fontSize: isMobile ? "16px" : "14px",
                          fontWeight: 300,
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
                          marginTop: "6px",
                        }}
                      >
                        <button
                          onClick={closeReply}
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
                          onClick={() => handleSubmitReply(comment)}
                          disabled={submitting || !replyText.trim()}
                          loading={submitting}
                        >
                          Post
                        </CommentButton>
                      </div>
                      {replyError && (
                        <p
                          style={{
                            fontFamily: "var(--font-dm-sans)",
                            fontSize: "12px",
                            fontWeight: 300,
                            color: "#DC2626",
                            margin: "4px 0 0",
                          }}
                        >
                          {replyError}
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </>
      )}
    </div>
  );
}
