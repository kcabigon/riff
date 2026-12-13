"use client";

// integration: antenna

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import FullScreenOverlay from "@/components/shared/FullScreenOverlay";
import { HISTORY_KEY, openStory, storyClosed } from "./store";
import {
  antennaStoryEmbedUrl,
  isAntennaMessage,
  type AntennaMessage,
} from "./story";

/**
 * Plays an Antenna story over the piece, filling the window. Mounted on its
 * own by openAntennaStory (open.ts) the first time a cover is tapped.
 *
 * - The story draws its own close button (`?close=1`) and tells us when it's
 *   tapped. Riff's X shows only until the story says it's ready, so there's
 *   always a way out if it fails to load.
 * - The browser's back button closes it (openAntennaStory pushed a history entry).
 *   ESC closes it too (when the piece, not the story, has focus; inside the
 *   story, Antenna sends "close").
 * - No browser full screen: song links in the story open a new tab, which
 *   would drop the page out of it.
 */
export default function StoryLayer() {
  const story = useSyncExternalStore(
    openStory.subscribe,
    openStory.get,
    () => null
  );
  // The story has said it's showing, with its own close button
  const [ready, setReady] = useState(false);
  const frameRef = useRef<HTMLIFrameElement>(null);

  const close = useCallback(() => {
    // Take back the entry openAntennaStory pushed; popstate then closes the layer
    if (window.history.state?.[HISTORY_KEY]) window.history.back();
    else storyClosed();
  }, []);

  // A new story starts without the story's own close button
  useEffect(() => {
    setReady(false);
  }, [story]);

  // Back button (or close() above): close
  useEffect(() => {
    if (!story) return;
    window.addEventListener("popstate", storyClosed);
    return () => window.removeEventListener("popstate", storyClosed);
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
