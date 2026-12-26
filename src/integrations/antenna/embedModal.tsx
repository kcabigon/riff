// integration: antenna

import type { MediaEmbedConfig } from "@/components/write/MediaEmbedModal";
import AntennaMark from "./AntennaMark";
import { ANTENNA_URL } from "./config";
import { parseAntennaStory } from "./story";

/** The write page's "Add Antenna" pop-up (MediaEmbedModal's "antenna"). */
export const antennaEmbedConfig: MediaEmbedConfig = {
  // "Add", like the other embeds: adding a story that already exists.
  // "Create Antenna" is kept for making one from the piece (the planned
  // export).
  manualTitle: "Add Antenna story",
  confirmTitle: "Add Antenna story",
  // The logo in place of "story", and one title for both: pasting a link
  // reads the same as adding one
  manualHeading: (
    <>
      Add Antenna <AntennaMark />
    </>
  ),
  confirmHeading: (
    <>
      Add Antenna <AntennaMark />
    </>
  ),
  actionLabel: "Add",
  placeholder: `${ANTENNA_URL.replace(/^https?:\/\//, "")}/@username/story`,
  // Exactly a story's link: <antenna>/@<username>/<slug>, nothing after
  validate: (url) => parseAntennaStory(url) !== null,
  errorMessage: "Please enter the link to an Antenna story",
};
