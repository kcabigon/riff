"use client";

import { useLayoutEffect, useRef, type RefObject } from "react";
import type { PageTurn } from "./useMagazineBook";

// How long a page takes to turn. Matches mag-leaf-turn in magazine.css.
const TURN_MS = 900;

type Side = "left" | "right";

// A still copy of one page: the whole strip, cloned and shifted so that the
// wanted half of the wanted spread shows through a page-sized window.
function pageCopy(strip: HTMLElement, spread: number, side: Side): HTMLElement {
  const copy = strip.cloneNode(true) as HTMLElement;
  // It's a picture of the page, not a second working one
  copy.querySelectorAll("[id]").forEach((el) => el.removeAttribute("id"));
  // Embeds would reload inside every copy; an empty frame keeps their space
  copy.querySelectorAll("iframe").forEach((el) => el.removeAttribute("src"));
  copy.setAttribute("aria-hidden", "true");
  copy.classList.add("mag-strip-copy");
  const screen = strip.clientWidth;
  const left = spread * screen + (side === "right" ? screen / 2 : 0);
  copy.style.transform = `translateX(${-left}px)`;
  return copy;
}

/**
 * The page-turn animation. The real strip has already jumped to the new
 * spread underneath; this draws, on top of it, the page being turned (the old
 * page on its front, the new facing page on its back) rotating over the
 * spine, and holds the old page on the far side in place until the turning
 * page lands on it.
 */
export default function PageFlip({
  turn,
  stripRef,
  onDone,
}: {
  turn: PageTurn;
  stripRef: RefObject<HTMLDivElement | null>;
  onDone: () => void;
}) {
  const staticRef = useRef<HTMLDivElement>(null);
  const frontRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLDivElement>(null);
  const forward = turn.to > turn.from;

  useLayoutEffect(() => {
    const strip = stripRef.current;
    const still = staticRef.current;
    const front = frontRef.current;
    const back = backRef.current;
    if (!strip || !still || !front || !back) return;

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      onDone();
      return;
    }

    // Forward: the right-hand page turns. Its front is the old right page,
    // its back the new left page, and the old left page stays put until
    // covered. Backward is the mirror image.
    const turning: Side = forward ? "right" : "left";
    const landing: Side = forward ? "left" : "right";
    still.replaceChildren(pageCopy(strip, turn.from, landing));
    front.replaceChildren(pageCopy(strip, turn.from, turning));
    back.replaceChildren(pageCopy(strip, turn.to, landing));

    const timer = window.setTimeout(onDone, TURN_MS);
    return () => window.clearTimeout(timer);
  }, [turn, forward, stripRef, onDone]);

  return (
    <div
      className={`mag-turn ${forward ? "mag-turn-forward" : "mag-turn-back"}`}
      aria-hidden="true"
    >
      <div ref={staticRef} className="mag-turn-still" />
      {/* Darkens the page being uncovered, as if the turning page shades it */}
      <div className="mag-turn-shade" />
      <div className="mag-leaf">
        <div ref={frontRef} className="mag-leaf-face mag-leaf-front" />
        <div ref={backRef} className="mag-leaf-face mag-leaf-back" />
      </div>
    </div>
  );
}
