// integration: antenna
//
// Opening a story over the page. The layer (StoryLayer) mounts itself the
// first time a cover is tapped, into its own spot on <body>, so no page has
// to include it: the read page, the public page and anything else that shows
// a piece's covers get it for free.

import { createElement } from "react";
import type { Root } from "react-dom/client";
import type { AntennaStory } from "./story";

// Marks the history entry pushed when a story opens
export const HISTORY_KEY = "riffAntennaLayer";

let current: AntennaStory | null = null;
// Where the reader was in the piece when the story opened
let scrollY = 0;
const listeners = new Set<() => void>();

/** The story showing, for StoryLayer (useSyncExternalStore). */
export const openStory = {
  get: () => current,
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};

function setStory(story: AntennaStory | null) {
  current = story;
  listeners.forEach((listener) => listener());
}

let root: Promise<Root> | null = null;

function mountLayer(): Promise<Root> {
  root ??= Promise.all([
    import("react-dom/client"),
    import("./StoryLayer"),
  ]).then(([{ createRoot }, { default: StoryLayer }]) => {
    const host = document.createElement("div");
    host.setAttribute("data-antenna-layer", "");
    document.body.append(host);
    const layer = createRoot(host);
    layer.render(createElement(StoryLayer));
    return layer;
  });
  return root;
}

/**
 * Plays a story over the page. Pushes a history entry, so the browser's back
 * button closes it instead of leaving the piece.
 */
export async function openAntennaStory(story: AntennaStory) {
  scrollY = window.scrollY;
  await mountLayer();
  window.history.pushState({ [HISTORY_KEY]: true }, "");
  setStory(story);
}

/** Closes the story (StoryLayer calls this on popstate). */
export function storyClosed() {
  setStory(null);
  // Back where the reader left the piece
  const top = scrollY;
  requestAnimationFrame(() => window.scrollTo({ top, behavior: "instant" }));
}
