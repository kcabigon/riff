"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type React from "react";
import { useRouter } from "next/navigation";
// Next.js doesn't export this enum publicly yet, but router.prefetch() reads
// it to choose between a partial (loading shell only) and a full prefetch.
import { PrefetchKind } from "next/dist/client/components/router-reducer/router-reducer-types";

interface UseTapFeedbackOptions {
  /** Auto-clear pending state after this many ms as a safety net (default 4000). */
  resetAfterMs?: number;
  /**
   * Page this element opens. When set, the page (data included) starts
   * loading as soon as the mouse moves onto the element. Only fetched on
   * hover, never just for being on screen, so it adds little server load
   * and the page is seconds old at most when it opens.
   *
   * Mouse only, on purpose: on a phone the earliest signal is a finger
   * touching down, but every scroll that starts on a card is also a touch,
   * so prefetching there would load a page per card scrolled past — for a
   * head start of only ~0.1s before the tap lands.
   */
  prefetchHref?: string;
}

/**
 * Tactile Neo-Brutalist press-down + subtle pending state for clickable cards
 * and navigation triggers.
 *
 * - `isPressed` is true while the pointer is held down (immediate 4px press feel).
 * - `isPending` becomes true when `triggerPending()` is called on navigation
 *   click, and auto-resets on browser Back (`pageshow`) or after a safety timeout
 *   so cancelled or back-cached navigations never leave an element stuck.
 */
export function useTapFeedback(options: UseTapFeedbackOptions = {}) {
  const { resetAfterMs = 4000, prefetchHref } = options;
  const router = useRouter();
  const [isPressed, setIsPressed] = useState(false);
  const [isPending, setIsPending] = useState(false);
  const timerRef = useRef<number | null>(null);

  const clearPending = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setIsPending(false);
    setIsPressed(false);
  }, []);

  const triggerPending = useCallback(() => {
    setIsPending(true);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setIsPending(false);
      timerRef.current = null;
    }, resetAfterMs);
  }, [resetAfterMs]);

  useEffect(() => {
    window.addEventListener("pageshow", clearPending);
    return () => {
      window.removeEventListener("pageshow", clearPending);
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, [clearPending]);

  const pointerHandlers = {
    onPointerEnter: (e: React.PointerEvent) => {
      // Called on every hover: Next.js skips the request while its copy is
      // still fresh and fetches again once it has expired (5 minutes).
      // Never the editor: a prefetched /write page carries the draft text and
      // is reused for up to 5 minutes, so reopening a draft after editing it
      // could load the older copy and autosave would write it back.
      if (
        prefetchHref &&
        !prefetchHref.startsWith("/write/") &&
        e.pointerType === "mouse"
      ) {
        router.prefetch(prefetchHref, { kind: PrefetchKind.FULL });
      }
    },
    onPointerDown: (e: React.PointerEvent) => {
      // Ignore secondary mouse buttons (e.g. right-click)
      if (e.pointerType === "mouse" && e.button !== 0) return;
      // Don't depress a card when the user presses a nested button, link, or
      // element with its own click handler (e.g. participant avatars).
      if (e.target instanceof HTMLElement && e.target !== e.currentTarget) {
        const nestedInteractive = e.target.closest(
          "button, a, [data-no-card-press]"
        );
        if (
          nestedInteractive &&
          nestedInteractive !== e.currentTarget &&
          e.currentTarget.contains(nestedInteractive)
        ) {
          return;
        }
      }
      setIsPressed(true);
    },
    onPointerUp: () => setIsPressed(false),
    onPointerLeave: () => setIsPressed(false),
    onPointerCancel: () => setIsPressed(false),
  };

  return {
    isPressed,
    isPending,
    triggerPending,
    clearPending,
    pointerHandlers,
  };
}
