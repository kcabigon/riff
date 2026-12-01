"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type React from "react";

interface UseTapFeedbackOptions {
  /** Auto-clear pending state after this many ms as a safety net (default 4000). */
  resetAfterMs?: number;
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
  const { resetAfterMs = 4000 } = options;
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
