"use client";

import { useState } from "react";
import { REACTIONS } from "@/lib/reactions";

interface ReactionPickerProps {
  onPick: (emoji: string) => void;
  disabled?: boolean;
}

// The five one-tap reactions. Shown in a comment box while it's empty, in the
// spot where Post sits once someone starts typing.
export default function ReactionPicker({
  onPick,
  disabled = false,
}: ReactionPickerProps) {
  const [hovered, setHovered] = useState<string | null>(null);

  return (
    <div
      className="comment-action-fade"
      role="group"
      aria-label="React"
      // Wider gaps between reactions than inside one, so the two-emoji
      // craft reaction reads as a single choice
      style={{ display: "flex", alignItems: "center", gap: "8px" }}
    >
      {REACTIONS.map((r) => (
        <button
          key={r.key}
          type="button"
          aria-label={`React with ${r.name}`}
          disabled={disabled}
          onClick={() => onPick(r.emoji)}
          onMouseEnter={() => setHovered(r.key)}
          onMouseLeave={() => setHovered(null)}
          style={{
            minWidth: "30px",
            height: "36px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "0 4px",
            border: "none",
            backgroundColor:
              hovered === r.key && !disabled ? "#F5F5F5" : "transparent",
            cursor: disabled ? "default" : "pointer",
            opacity: disabled ? 0.5 : 1,
            fontSize: "20px",
            lineHeight: 1,
            // Pulls the pair's two emoji together
            letterSpacing: "-2px",
            transition: "background-color 0.15s ease",
          }}
        >
          {r.emoji}
        </button>
      ))}
    </div>
  );
}
