"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import FullScreenOverlay from "@/components/shared/FullScreenOverlay";
import {
  ANTENNA_OPEN_EVENT,
  antennaStoryEmbedUrl,
  isAntennaMessage,
  type AntennaMessage,
  type AntennaOpenDetail,
  type AntennaStory,
} from "@/lib/antenna";

// Marks the history entry pushed when the story opens
const HISTORY_KEY = "riffAntennaLayer";

/**
 * Plays an Antenna story over the piece, filling the window, when a story's
 * cover is tapped (the Antenna embed sends ANTENNA_OPEN_EVENT). Mount one per
 * page that shows pieces with their covers: the read page and the public
 * page.
 *
 * - The story draws its own close button (`?close=1`) and tells us when it's
 *   tapped. Riff's X shows only until the story says it's ready, so there's
 *   always a way out if it fails to load.
 * - Opening pushes a history entry, so the browser's back button closes the
 *   story instead of leaving the piece. ESC closes it too (when the piece,
 *   not the story, has focus; inside the story, Antenna sends "close").
 * - No browser full screen: song links in the story open a new tab, which
 *   would drop the page out of it.
 * - Closing puts the reader back where they were in the piece.
 */
export default function AntennaStoryLayer() {
  const [story, setStory] = useState<AntennaStory | null>(null);
  // The story has said it's showing, with its own close button
  const [ready, setReady] = useState(false);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const scrollYRef = useRef(0);

  useEffect(() => {
    const onOpen = (event: Event) => {
      const detail = (event as CustomEvent<AntennaOpenDetail>).detail;
      if (!detail?.story) return;
      scrollYRef.current = window.scrollY;
      window.history.pushState({ [HISTORY_KEY]: true }, "");
      setReady(false);
      setStory(detail.story);
    };
    window.addEventListener(ANTENNA_OPEN_EVENT, onOpen);
    return () => window.removeEventListener(ANTENNA_OPEN_EVENT, onOpen);
  }, []);

  const close = useCallback(() => {
    // Take back the entry we pushed; popstate then closes the layer
    if (window.history.state?.[HISTORY_KEY]) window.history.back();
    else setStory(null);
  }, []);

  // Back button (or close() above): close
  useEffect(() => {
    if (!story) return;
    const onPopState = () => setStory(null);
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [story]);

  // What the story tells us, from Antenna and from this layer's frame only
  useEffect(() => {
    if (!story) return;
    const onMessage = (event: MessageEvent) => {
      if (!isAntennaMessage(event)) return;
      if (event.source !== frameRef.current?.contentWindow) return;
      const { type } = event.data as AntennaMessage;
      if (type === "ready") setReady(true);
      else if (type === "close") close();
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [story, close]);

  // Once closed, make sure the reader is where they left the piece
  const wasOpen = useRef(false);
  useEffect(() => {
    if (story) {
      wasOpen.current = true;
      return;
    }
    if (!wasOpen.current) return;
    wasOpen.current = false;
    requestAnimationFrame(() =>
      window.scrollTo({ top: scrollYRef.current, behavior: "instant" })
    );
  }, [story]);

  return (
    <FullScreenOverlay
      isOpen={!!story}
      onClose={close}
      ariaLabel="Antenna story"
      showClose={!ready}
    >
      {story && (
        <iframe
          ref={frameRef}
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
