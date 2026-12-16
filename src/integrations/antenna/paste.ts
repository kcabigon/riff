// integration: antenna

import { ANTENNA_ENABLED } from "./config";
import { parseAntennaStory } from "./story";

/**
 * The story link in pasted text, for the write page to offer as an embed;
 * null when it isn't one, or Antenna is turned off.
 */
export function antennaPasteLink(text: string): string | null {
  if (!ANTENNA_ENABLED) return null;
  return parseAntennaStory(text)?.url ?? null;
}
