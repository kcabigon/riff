// integration: antenna
//
// Which story is playing over the page, shared by open.ts (which opens one)
// and StoryLayer (which shows it and closes it).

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

/** Shows a story, remembering where the reader was in the piece. */
export function storyOpened(story: AntennaStory) {
  scrollY = window.scrollY;
  setStory(story);
}

/** Closes the story (StoryLayer calls this on popstate). */
export function storyClosed() {
  setStory(null);
  // Back where the reader left the piece
  const top = scrollY;
  requestAnimationFrame(() => window.scrollTo({ top, behavior: "instant" }));
}
