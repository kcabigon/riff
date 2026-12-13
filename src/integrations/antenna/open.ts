// integration: antenna
//
// Opening a story over the page. The layer (StoryLayer) mounts itself the
// first time a cover is tapped, into its own spot on <body>, so no page has
// to include it: the read page, the public page and anything else that shows
// a piece's covers get it for free.

import { createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { AntennaStory } from "./story";
import { HISTORY_KEY, openStory, storyOpened } from "./store";
// Loaded with the covers, not on the first tap: nothing to fetch then, so
// nothing that can fail (e.g. after a deploy replaces the old files)
import StoryLayer from "./StoryLayer";

let root: Root | null = null;

function mountLayer() {
  if (root) return;
  const host = document.createElement("div");
  host.setAttribute("data-antenna-layer", "");
  document.body.append(host);
  root = createRoot(host);
  root.render(createElement(StoryLayer));
}

/**
 * Plays a story over the page. Pushes a history entry, so the browser's back
 * button closes it instead of leaving the piece. A tap while a story is
 * already open does nothing (no second history entry to strand Back on).
 */
export function openAntennaStory(story: AntennaStory) {
  if (openStory.get()) return;
  mountLayer();
  window.history.pushState({ [HISTORY_KEY]: true }, "");
  storyOpened(story);
}
