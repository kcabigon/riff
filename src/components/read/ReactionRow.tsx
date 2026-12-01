"use client";

import { useEffect, useState } from "react";
import { CommentAuthor } from "@/types";
import {
  LONGEST_MOTION_MS,
  MOTION_STAGGER_MS,
  motionMs,
  reactionKey,
  reactorNames,
  summarizeReactions,
} from "@/lib/reactions";

export interface ReactionComment {
  id: string;
  content: string;
  selectionStart: number | null;
  selectionEnd: number | null;
  selectedText: string;
  authorId: string;
  createdAt: string;
  updatedAt: string;
  author: CommentAuthor;
}

interface ReactionRowProps {
  // Every reaction on this passage, earliest first
  members: ReactionComment[];
  currentUserId: string;
  onReact: (emoji: string) => void;
  // ids to remove, and the ids left on the passage (earliest first)
  onUnreact: (removeIds: string[], remainingIds: string[]) => void;
  // "margin" floats in the desktop sidebar; "modal" sits in the mobile modal
  variant?: "margin" | "modal";
  color?: string;
  quote?: string | null;
}

// A passage's reactions as a row of bare pills, one per emoji, each naming
// who reacted under it: "You and Kyle". Tap one to add yours or take it back. No
// border or fill at rest; desktop gets a light fill on hover, and a tap
// presses the pill in slightly (see .reaction-pill in reactions.css). A
// different emoji is added the way the first was: select the passage and pick
// it in the comment box.
//
// Each emotion moves like itself (.reaction-motion-* in reactions.css; none of
// it plays with reduce motion on): ✨✍️ twinkles and scribbles, ❤️ beats,
// 💯 stamps down, 😮 gasps, 😂 laughs. In the mobile modal it plays once, one
// emoji after another, as the modal opens, which also hints they're tappable
// (on desktop the stickers in the text have that moment). In both, it plays
// again on the one you add, with a "+1" that floats up and fades.
// The modal's opening motion waits for the eye to land on it
const OPEN_DELAY_MS = 300;

export default function ReactionRow({
  members,
  currentUserId,
  onReact,
  onUnreact,
  variant = "margin",
  color = "#01EFFC",
  quote,
}: ReactionRowProps) {
  const summaries = summarizeReactions(members, currentUserId);
  const isMargin = variant === "margin";

  // The opening motion plays once as the mobile modal opens, not when a
  // reaction changes afterward. On desktop the stickers in the text come
  // alive instead, so the margin row just appears.
  const [intro, setIntro] = useState(!isMargin);
  useEffect(() => {
    if (isMargin) return;
    const timer = setTimeout(
      () => setIntro(false),
      OPEN_DELAY_MS + LONGEST_MOTION_MS + MOTION_STAGGER_MS * summaries.length
    );
    return () => clearTimeout(timer);
    // Once, on open
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The emoji just added, keyed by time so tapping again replays the pop
  const [pop, setPop] = useState<{
    emoji: string;
    key: string;
    at: number;
  } | null>(null);
  useEffect(() => {
    if (!pop) return;
    const timer = setTimeout(() => setPop(null), motionMs(pop.key) + 100);
    return () => clearTimeout(timer);
  }, [pop]);

  const toggle = (emoji: string) => {
    const summary = summaries.find((s) => s.emoji === emoji);
    if (!summary?.hasReacted) {
      onReact(emoji);
      setPop({ emoji, key: reactionKey(emoji) ?? "", at: Date.now() });
      return;
    }
    onUnreact(
      summary.mineIds,
      members.filter((m) => !summary.mineIds.includes(m.id)).map((m) => m.id)
    );
  };

  return (
    <div>
      {quote && (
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
          {quote}
        </p>
      )}

      <div
        style={{
          display: "flex",
          // Pills side by side, each with its names under the emoji
          flexWrap: "wrap",
          alignItems: "flex-start",
          gap: "4px",
          // Line the emoji up with the text edge, not the pill's padding
          marginLeft: "-8px",
        }}
      >
        {summaries.map((s, index) => {
          const names = reactorNames(s.authors, currentUserId);
          const popping = pop?.emoji === s.emoji;
          const opening = intro && !popping;
          return (
            <div
              key={s.emoji}
              style={{ position: "relative", maxWidth: "100%" }}
            >
              <button
                type="button"
                className="reaction-pill"
                onClick={(e) => {
                  e.stopPropagation();
                  toggle(s.emoji);
                }}
                aria-pressed={s.hasReacted}
                aria-label={`${s.emoji} from ${names}. ${
                  s.hasReacted ? "Remove yours" : "Add yours"
                }`}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "flex-start",
                  gap: "4px",
                  minHeight: "36px",
                  padding: "4px 8px",
                  maxWidth: "100%",
                  border: "none",
                  cursor: "pointer",
                  textAlign: "left",
                }}
              >
                <span
                  key={popping ? pop.at : "rest"}
                  className={
                    popping || opening ? `reaction-motion-${s.key}` : undefined
                  }
                  style={{
                    position: "relative",
                    fontSize: "20px",
                    lineHeight: 1,
                    flexShrink: 0,
                    letterSpacing: "-2px",
                    whiteSpace: "nowrap",
                    display: "flex",
                    alignItems: "center",
                    animationDelay: opening
                      ? `${OPEN_DELAY_MS + index * MOTION_STAGGER_MS}ms`
                      : undefined,
                    // Craft animates its sparkle and hand separately, so
                    // they read the delay from here
                    ["--motion-ms" as string]: `${motionMs(s.key)}ms`,
                    ["--motion-delay" as string]: opening
                      ? `${OPEN_DELAY_MS + index * MOTION_STAGGER_MS}ms`
                      : "0ms",
                  }}
                >
                  {s.key === "craft" ? (
                    <>
                      <span className="craft-sparkle">✨</span>
                      <span className="craft-hand">
                        {s.emoji.slice("✨".length)}
                      </span>
                    </>
                  ) : (
                    s.emoji
                  )}
                  {popping && (
                    <span aria-hidden className="reaction-plus-one">
                      +1
                    </span>
                  )}
                </span>
                <span
                  style={{
                    minWidth: 0,
                    fontFamily: "var(--font-dm-sans)",
                    fontSize: "12px",
                    fontWeight: 300,
                    lineHeight: 1.4,
                    color: "#808080",
                    overflowWrap: "break-word",
                    // Keeps a pill narrow enough to sit beside another in the
                    // desktop margin; longer lists wrap onto the next line
                    ...(isMargin ? { maxWidth: "132px" } : {}),
                  }}
                >
                  {names}
                </span>
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
