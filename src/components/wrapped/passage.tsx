"use client";

import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";

// A Line of the Year: the writer's whole paragraph, as large as the screen
// allows. It steps the type down to fit; only if even the smallest size won't
// hold the paragraph does it trim to the sentences around the part readers
// highlighted, marking the cuts with "…". The highlighted part reads in full
// white with an underline; the rest of the paragraph is a little quieter.

const SIZES = [32, 28, 24, 22, 20, 18];
// Room the rest of the slide takes: top bar and padding, the label, the
// byline under the passage, and the bottom padding
const RESERVED_HEIGHT = 340;

interface Sentence {
  start: number;
  end: number;
}

// Sentence spans by offset, so the highlight can be located among them
function sentencesOf(text: string): Sentence[] {
  const spans: Sentence[] = [];
  const re = /[^.!?…]+(?:[.!?…]+["”’)]*|$)\s*/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    if (!m[0]) {
      re.lastIndex++;
      continue;
    }
    spans.push({ start: m.index, end: m.index + m[0].length });
  }
  return spans.length ? spans : [{ start: 0, end: text.length }];
}

interface Fit {
  size: number;
  start: number; // the shown slice of the paragraph
  end: number;
}

export function FittedPassage({
  text,
  highlight,
  accent,
  style,
}: {
  text: string;
  highlight: { start: number; end: number };
  accent: string;
  style?: CSSProperties;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const probeRef = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<Fit>({
    size: SIZES[0],
    start: 0,
    end: text.length,
  });

  useLayoutEffect(() => {
    const box = boxRef.current;
    const probe = probeRef.current;
    if (!box || !probe) return;

    const measure = () => {
      const room = Math.max(160, window.innerHeight - RESERVED_HEIGHT);
      probe.style.width = `${box.clientWidth}px`;
      const fits = (size: number, start: number, end: number) => {
        probe.style.fontSize = `${size}px`;
        probe.textContent = `${start > 0 ? "…" : ""}“${text
          .slice(start, end)
          .trim()}”${end < text.length ? "…" : ""}`;
        return probe.scrollHeight <= room;
      };

      // The whole paragraph at the biggest size that holds it
      for (const size of SIZES) {
        if (fits(size, 0, text.length)) {
          setFit({ size, start: 0, end: text.length });
          return;
        }
      }

      // Otherwise the smallest size, and as many sentences around the
      // highlight as fit, growing forward first, then back
      const size = SIZES[SIZES.length - 1];
      const sentences = sentencesOf(text);
      const first = Math.max(
        0,
        sentences.findIndex((s) => s.end > highlight.start)
      );
      let last = first;
      while (
        last + 1 < sentences.length &&
        sentences[last + 1].start < highlight.end
      ) {
        last++;
      }
      let lo = first;
      let hi = last;
      let grew = true;
      while (grew) {
        grew = false;
        if (
          hi + 1 < sentences.length &&
          fits(size, sentences[lo].start, sentences[hi + 1].end)
        ) {
          hi++;
          grew = true;
        }
        if (lo > 0 && fits(size, sentences[lo - 1].start, sentences[hi].end)) {
          lo--;
          grew = true;
        }
      }
      setFit({ size, start: sentences[lo].start, end: sentences[hi].end });
    };

    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [text, highlight.start, highlight.end]);

  // Split the shown slice into before / highlighted / after
  const clamp = (n: number) => Math.min(Math.max(n, fit.start), fit.end);
  const hStart = clamp(highlight.start);
  const hEnd = clamp(highlight.end);
  const before = text.slice(fit.start, hStart).trimStart();
  const marked = text.slice(hStart, hEnd);
  const after = text.slice(hEnd, fit.end).trimEnd();

  const type: CSSProperties = {
    fontFamily: "var(--font-dm-serif-text)",
    lineHeight: 1.35,
    margin: 0,
  };

  return (
    <div ref={boxRef} style={{ position: "relative", ...style }}>
      {/* Invisible copy used to measure what fits */}
      <div
        ref={probeRef}
        aria-hidden="true"
        style={{
          ...type,
          position: "absolute",
          visibility: "hidden",
          pointerEvents: "none",
          left: 0,
          top: 0,
        }}
      />
      <blockquote style={{ ...type, fontSize: `${fit.size}px` }}>
        {fit.start > 0 && "…"}“
        <span style={{ color: "rgba(255,255,255,0.72)" }}>{before}</span>
        <span
          style={{
            color: "#FFFFFF",
            // A thin, half-strength underline: a hint, not a marker
            textDecoration: `underline color-mix(in srgb, ${accent} 55%, transparent)`,
            textDecorationThickness: 1.5,
            textUnderlineOffset: "0.2em",
          }}
        >
          {marked}
        </span>
        <span style={{ color: "rgba(255,255,255,0.72)" }}>{after}</span>”
        {fit.end < text.length && "…"}
      </blockquote>
    </div>
  );
}
