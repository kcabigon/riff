"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";

// The parts of an issue in the page-turning view. A spread is the two facing
// pages on screen at once. The cover, contents and colophon are one spread
// each; a piece takes as many as its opener page plus its text pages need.
export const COVER = "cover";
export const CONTENTS = "contents";
export const COLOPHON = "colophon";

interface Section {
  key: string;
  spreads: number;
}

// Where the reader is: a section, and how many spreads into it. Kept this way
// (rather than as one running number) so that when an earlier piece gains or
// loses a page, say as its photos load, the reader stays on the same piece.
interface Position {
  key: string;
  offset: number;
}

// A page turn in progress: the spread being left and the one arriving
export interface PageTurn {
  from: number;
  to: number;
  // Changes with every turn, so a new turn restarts the animation
  id: number;
}

// Wait this long after a trackpad or wheel turn before taking another, so one
// swipe turns one spread
const WHEEL_COOLDOWN_MS = 900;
// Text columns on a page. Matches the column-count in magazine.css.
const COLUMNS_PER_PAGE = 2;
// Smallest wheel movement that counts as a turn
const WHEEL_THRESHOLD = 24;

// A piece's spreads: its opener page plus its text pages, two to a spread
export function spreadsFor(textPages: number): number {
  return Math.ceil((1 + textPages) / 2);
}

/**
 * The page-turning view of the magazine. Each article's text is laid out by
 * CSS in page-sized columns (magazine.css); this counts those pages, places
 * every section on the strip, and moves the strip one spread at a time.
 */
export function useMagazineBook({
  enabled,
  stripRef,
  pieceIds,
}: {
  enabled: boolean;
  // The horizontal strip holding every section side by side
  stripRef: RefObject<HTMLDivElement | null>;
  pieceIds: string[];
}) {
  // Text pages per piece, counted from the page once it has laid out
  const [textPages, setTextPages] = useState<Record<string, number>>({});
  const [position, setPosition] = useState<Position>({ key: COVER, offset: 0 });

  const sections = useMemo<Section[]>(
    () => [
      { key: COVER, spreads: 1 },
      { key: CONTENTS, spreads: 1 },
      ...pieceIds.map((id) => ({
        key: id,
        spreads: spreadsFor(textPages[id] ?? 1),
      })),
      { key: COLOPHON, spreads: 1 },
    ],
    [pieceIds, textPages]
  );

  const totalSpreads = sections.reduce((sum, s) => sum + s.spreads, 0);

  // The spread on screen, counted from the cover (0)
  const spread = useMemo(() => {
    let start = 0;
    for (const section of sections) {
      if (section.key === position.key) {
        return start + Math.min(position.offset, section.spreads - 1);
      }
      start += section.spreads;
    }
    return 0;
  }, [sections, position]);

  const positionAt = useCallback(
    (index: number): Position => {
      let start = 0;
      for (const section of sections) {
        if (index < start + section.spreads) {
          return { key: section.key, offset: index - start };
        }
        start += section.spreads;
      }
      return { key: COLOPHON, offset: 0 };
    },
    [sections]
  );

  // The turn being animated, if any (PageFlip draws it over the strip, which
  // itself jumps straight to the new spread)
  const [pageTurn, setPageTurn] = useState<PageTurn | null>(null);
  const turnCount = useRef(0);
  const endPageTurn = useCallback(() => setPageTurn(null), []);

  const turnTo = useCallback(
    (next: number) => {
      if (next === spread) return;
      turnCount.current += 1;
      setPageTurn({ from: spread, to: next, id: turnCount.current });
      setPosition(positionAt(next));
    },
    [spread, positionAt]
  );

  const turn = useCallback(
    (delta: number) => {
      turnTo(Math.max(0, Math.min(totalSpreads - 1, spread + delta)));
    },
    [spread, totalSpreads, turnTo]
  );

  // Open a section (the contents, a piece) at its first spread
  const goTo = useCallback(
    (key: string) => {
      let start = 0;
      for (const section of sections) {
        if (section.key === key) {
          turnTo(start);
          return;
        }
        start += section.spreads;
      }
    },
    [sections, turnTo]
  );

  // Count each piece's text pages. Its text runs through columns half a page
  // wide (two to a page), and the marker at the very end of the text sits in
  // the last column used.
  const measure = useCallback(() => {
    const strip = stripRef.current;
    if (!enabled || !strip) return;
    const columnWidth = strip.clientWidth / 2 / COLUMNS_PER_PAGE;
    if (columnWidth <= 0) return;
    const counted: Record<string, number> = {};
    for (const article of strip.querySelectorAll<HTMLElement>(
      "[data-piece-id]"
    )) {
      const body = article.querySelector(".mag-body");
      const end = article.querySelector(".mag-flow-end");
      if (!body || !end) continue;
      const distance =
        end.getBoundingClientRect().left - body.getBoundingClientRect().left;
      const columns = Math.floor((distance + 1) / columnWidth) + 1;
      counted[article.dataset.pieceId as string] = Math.max(
        1,
        Math.ceil(columns / COLUMNS_PER_PAGE)
      );
    }
    setTextPages((prev) => {
      const ids = Object.keys(counted);
      const same =
        ids.length === Object.keys(prev).length &&
        ids.every((id) => prev[id] === counted[id]);
      return same ? prev : counted;
    });
  }, [enabled, stripRef]);

  // Recount when anything that changes the layout happens: the window
  // resizing, fonts arriving, a photo loading
  useEffect(() => {
    const strip = stripRef.current;
    if (!enabled || !strip) return;
    measure();
    // A late pass for anything that settles after the first layout
    const settle = window.setTimeout(measure, 1000);
    window.addEventListener("resize", measure);
    // An image's load event doesn't bubble, so catch it on the way down
    strip.addEventListener("load", measure, true);
    document.fonts?.ready.then(measure).catch(() => {});
    return () => {
      window.clearTimeout(settle);
      window.removeEventListener("resize", measure);
      strip.removeEventListener("load", measure, true);
    };
  }, [enabled, stripRef, measure]);

  // Bring the current spread on screen
  useLayoutEffect(() => {
    const strip = stripRef.current;
    if (!strip) return;
    if (!enabled) {
      strip.scrollLeft = 0;
      return;
    }
    strip.scrollTo({ left: spread * strip.clientWidth, behavior: "instant" });
  }, [enabled, stripRef, spread, textPages]);

  // Keep the spread in place when the window changes size
  useEffect(() => {
    const strip = stripRef.current;
    if (!enabled || !strip) return;
    const onResize = () => {
      strip.scrollTo({
        left: spread * strip.clientWidth,
        behavior: "instant",
      });
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [enabled, stripRef, spread]);

  // Arrow keys turn the page, unless the reader is typing a comment
  useEffect(() => {
    if (!enabled) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target?.closest("input, textarea, [contenteditable='true']") ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey
      ) {
        return;
      }
      if (event.key === "ArrowRight" || event.key === "PageDown") {
        event.preventDefault();
        turn(1);
      } else if (event.key === "ArrowLeft" || event.key === "PageUp") {
        event.preventDefault();
        turn(-1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [enabled, turn]);

  // A trackpad swipe or wheel scroll over a page turns it. Only over the
  // pages themselves, so scrolling a comment pop-up or the contents list
  // doesn't turn the page underneath.
  const lastWheel = useRef(0);
  useEffect(() => {
    const strip = stripRef.current;
    if (!enabled || !strip) return;
    const onWheel = (event: WheelEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target?.closest("[data-mag-page]")) return;
      const scroller = target.closest<HTMLElement>("[data-mag-scroll]");
      if (scroller && scroller.scrollHeight > scroller.clientHeight) return;
      const amount =
        Math.abs(event.deltaX) > Math.abs(event.deltaY)
          ? event.deltaX
          : event.deltaY;
      if (Math.abs(amount) < WHEEL_THRESHOLD) return;
      const now = Date.now();
      if (now - lastWheel.current < WHEEL_COOLDOWN_MS) return;
      lastWheel.current = now;
      turn(amount > 0 ? 1 : -1);
    };
    strip.addEventListener("wheel", onWheel, { passive: true });
    return () => strip.removeEventListener("wheel", onWheel);
  }, [enabled, stripRef, turn]);

  return {
    textPages,
    position,
    spread,
    totalSpreads,
    turn,
    goTo,
    measure,
    pageTurn,
    endPageTurn,
  };
}
