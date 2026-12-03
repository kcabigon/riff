"use client";

import { useEffect, useMemo, useState } from "react";
import RiffMark from "@/components/shared/RiffMark";
import { useMediaQuery } from "@/hooks/useMediaQuery";

// How the lines are written: a steady hand with a little unevenness, a beat
// after punctuation, a pause to read, then a quick erase
const TYPE_MS = 42;
const PUNCTUATION_PAUSE_MS = 220;
const HOLD_MS = 2800;
const ERASE_MS = 14;
const ERASE_STEP = 3;
const BETWEEN_MS = 350;

type Phase = "typing" | "holding" | "erasing" | "between";

// Lines that write themselves out one after another, with the Riff mark
// blinking at the end like a cursor. With reduced motion, the first line
// just sits there. Decorative: hidden from screen readers.
export default function TypedLines({
  lines,
  onLine,
  style,
}: {
  lines: string[];
  // Told which line is being written, as each one starts
  onLine?: (index: number) => void;
  style?: React.CSSProperties;
}) {
  const reduced = useMediaQuery("(prefers-reduced-motion: reduce)");
  const [index, setIndex] = useState(0);
  const [shown, setShown] = useState(0);
  const [phase, setPhase] = useState<Phase>("typing");
  // By character, not by UTF-16 unit, so an emoji never shows half-typed
  const current = lines[index] ?? "";
  const line = useMemo(() => Array.from(current), [current]);

  useEffect(() => {
    if (reduced || lines.length === 0) return;
    let wait: number;
    let next: () => void;
    if (phase === "typing") {
      if (shown < line.length) {
        const typed = line[shown];
        // A little unevenness, the same every time for a given letter
        wait = TYPE_MS + (typed.charCodeAt(0) % 4) * 9;
        if (/[,.;:!?—]/.test(typed)) wait += PUNCTUATION_PAUSE_MS;
        next = () => setShown(shown + 1);
      } else {
        wait = 0;
        next = () => setPhase("holding");
      }
    } else if (phase === "holding") {
      wait = HOLD_MS;
      next = () => setPhase("erasing");
    } else if (phase === "erasing") {
      if (shown > 0) {
        wait = ERASE_MS;
        next = () => setShown(Math.max(0, shown - ERASE_STEP));
      } else {
        wait = 0;
        next = () => setPhase("between");
      }
    } else {
      wait = BETWEEN_MS;
      next = () => {
        const upcoming = (index + 1) % lines.length;
        setIndex(upcoming);
        onLine?.(upcoming);
        setPhase("typing");
      };
    }
    const timer = window.setTimeout(next, wait);
    return () => window.clearTimeout(timer);
  }, [reduced, lines.length, line, shown, phase, index, onLine]);

  if (lines.length === 0) return null;
  const text = reduced ? lines[0] : line.slice(0, shown).join("");

  return (
    <p aria-hidden="true" className="wr-typed" style={{ margin: 0, ...style }}>
      {text}
      <span
        style={{
          display: "inline-block",
          marginLeft: 4,
          verticalAlign: "-0.1em",
        }}
      >
        <RiffMark width={14} caret />
      </span>
    </p>
  );
}
