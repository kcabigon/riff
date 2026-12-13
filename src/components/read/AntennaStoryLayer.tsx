"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import FullScreenOverlay from "@/components/shared/FullScreenOverlay";
import {
  ANTENNA_OPEN_EVENT,
  antennaStoryEmbedUrl,
  type AntennaOpenDetail,
  type AntennaStory,
} from "@/lib/antenna";

// Marks the history entry pushed when the story opens
const HISTORY_KEY = "riffAntennaLayer";

/**
 * Plays an Antenna story full screen over the piece, when a story's cover
 * is tapped (the Antenna embed sends ANTENNA_OPEN_EVENT). Mount one per page
 * that shows pieces with their covers: the read page and the public page.
 *
 * - Opening pushes a history entry, so the browser's back button closes the
 *   story instead of leaving the piece.
 * - On desktop and Android it also asks for browser full screen; iPhone
 *   Safari can't, and the layer fills the page there.
 * - Closing puts the reader back where they were in the piece.
 */
export default function AntennaStoryLayer() {
  const [story, setStory] = useState<AntennaStory | null>(null);
  const scrollYRef = useRef(0);

  useEffect(() => {
    const onOpen = (event: Event) => {
      const detail = (event as CustomEvent<AntennaOpenDetail>).detail;
      if (!detail?.story) return;
      scrollYRef.current = window.scrollY;

      // Still inside the reader's tap, which browser full screen requires
      const root = document.documentElement;
      if (document.fullscreenEnabled && root.requestFullscreen) {
        root.requestFullscreen().catch(() => {});
      }

      window.history.pushState({ [HISTORY_KEY]: true }, "");
      setStory(detail.story);
    };
    window.addEventListener(ANTENNA_OPEN_EVENT, onOpen);
    return () => window.removeEventListener(ANTENNA_OPEN_EVENT, onOpen);
  }, []);

  // Back button (or our own history.back() below): close
  useEffect(() => {
    if (!story) return;
    const onPopState = () => setStory(null);
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [story]);

  // Once closed: leave browser full screen and return to the same spot
  // (going in and out of full screen resizes the page, which can move it)
  const wasOpen = useRef(false);
  useEffect(() => {
    if (story) {
      wasOpen.current = true;
      return;
    }
    if (!wasOpen.current) return;
    wasOpen.current = false;
    const restore = () =>
      requestAnimationFrame(() =>
        window.scrollTo({ top: scrollYRef.current, behavior: "instant" })
      );
    if (document.fullscreenElement) {
      document.exitFullscreen().then(restore, restore);
    } else {
      restore();
    }
  }, [story]);

  const close = useCallback(() => {
    // Take back the entry we pushed; popstate then closes the layer
    if (window.history.state?.[HISTORY_KEY]) window.history.back();
    else setStory(null);
  }, []);

  return (
    <FullScreenOverlay
      isOpen={!!story}
      onClose={close}
      ariaLabel="Antenna story"
    >
      {story && (
        <iframe
          src={antennaStoryEmbedUrl(story)}
          title="Antenna story"
          allow="autoplay; fullscreen"
          sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
          style={{
            position: "fixed",
            inset: 0,
            width: "100%",
            height: "100%",
            border: 0,
            display: "block",
            background: "#000",
            zIndex: 1,
          }}
        />
      )}
    </FullScreenOverlay>
  );
}
