// integration: antenna
//
// Antenna stories by their link (`<antenna>/@<username>/<slug>`): which links
// count, the addresses of a story's embeds, and the messages a story's
// embed sends Riff. Links without the "@" are the older form, still saved in
// pieces, and count too.

import { ANTENNA_URL } from "./config";

// Antenna's own rules for the two parts of a story's link
const USERNAME = /^[a-z][a-z0-9-]{1,28}[a-z0-9]$/;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const MAX_SLUG = 60;
// Antenna pages that look like a story's link but aren't one
const NOT_STORIES = new Set(["embed", "import"]);

export interface AntennaStory {
  /** Without the "@": the embed addresses and return signature use it bare */
  username: string;
  slug: string;
  /** The story's link, `<antenna>/@<username>/<slug>`: what the piece stores */
  url: string;
  /**
   * Whether it's on the Antenna this build talks to (ANTENNA_URL). A piece
   * can hold a story from another one: local and staging share a database
   * but not an Antenna, and the production address could move.
   */
  current: boolean;
}

/** A story link's parts, on any host; null when it isn't one. */
function storyParts(
  input: string | null | undefined
): { link: URL; username: string; slug: string } | null {
  if (!input) return null;
  const trimmed = input.trim();
  const withScheme = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  let link: URL;
  try {
    link = new URL(withScheme);
  } catch {
    return null;
  }
  if (link.search || link.hash || withScheme.includes("?")) return null;

  const parts = link.pathname.replace(/\/$/, "").split("/").slice(1);
  if (parts.length !== 2) return null;
  const username = parts[0].replace(/^@/, "");
  const slug = parts[1];
  if (!USERNAME.test(username) || NOT_STORIES.has(username)) return null;
  if (!SLUG.test(slug) || slug.length > MAX_SLUG) return null;
  return { link, username, slug };
}

/**
 * The Antenna story a link points to, or null when it isn't exactly a story
 * on this Riff's Antenna (another site, another page, or anything after the
 * slug: a query, a fragment or more path). For links a writer adds: pasted
 * or typed.
 */
export function parseAntennaStory(
  input: string | null | undefined
): AntennaStory | null {
  const parts = storyParts(input);
  if (!parts) return null;
  let antenna: URL;
  try {
    antenna = new URL(ANTENNA_URL);
  } catch {
    return null;
  }
  // Same host; http is only accepted when the setting itself is http (local)
  if (parts.link.host !== antenna.host) return null;
  if (parts.link.protocol !== antenna.protocol && antenna.protocol === "https:")
    return null;
  const { username, slug } = parts;
  return {
    username,
    slug,
    url: `${ANTENNA_URL}/@${username}/${slug}`,
    current: true,
  };
}

/**
 * A story already saved in a piece, kept whatever its host (an older link
 * gains the "@"), so opening and saving a piece never drops it. Only
 * `current` stories are shown (Riff frames its own Antenna only); others stay
 * in the piece.
 */
export function readStoredStory(
  input: string | null | undefined
): AntennaStory | null {
  const current = parseAntennaStory(input);
  if (current) return current;
  const parts = storyParts(input);
  if (!parts) return null;
  const { link, username, slug } = parts;
  return {
    username,
    slug,
    url: `${link.origin}/@${username}/${slug}`,
    current: false,
  };
}

/** Antenna's cover player: the story's cover, shown in the piece at rest. */
export function antennaCoverUrl(story: AntennaStory): string {
  return `${ANTENNA_URL}/embed/${story.username}/${story.slug}/cover`;
}

/**
 * The whole story, for the full-screen layer. `close=1` asks Antenna to draw
 * its own close button, which tells Riff through an AntennaMessage.
 */
export function antennaStoryEmbedUrl(story: AntennaStory): string {
  return `${ANTENNA_URL}/embed/${story.username}/${story.slug}?close=1`;
}

/**
 * What the story's embed tells the page around it (window.postMessage):
 * "ready" once the reader is showing (it has its own close button then),
 * "close" when the reader taps that button or presses Escape inside it.
 */
export interface AntennaMessage {
  source: "antenna";
  type: "ready" | "close";
}

export function isAntennaMessage(event: MessageEvent): boolean {
  let origin: string;
  try {
    origin = new URL(ANTENNA_URL).origin;
  } catch {
    return false;
  }
  return event.origin === origin && event.data?.source === "antenna";
}
