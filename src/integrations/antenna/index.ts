// integration: antenna
//
// Antenna (antenna.page) turns writing into scored, cinematic stories. Riff
// pieces can embed a Live Antenna story: the writer pastes its link or uses
// the toolbar's Antenna button, and readers tap its moving cover to play it
// over the piece. ARCHITECTURE.md → "Antenna" describes it in full.
//
// Everything that's only about Antenna lives in this folder. Riff imports it
// in these places only, each marked `integration: antenna` (search for that
// to find them all):
//
//   src/components/editor/extensions/sharedExtensions.ts  registers the embed
//   src/components/write/WritePage.tsx                    paste, pop-up, insert
//   src/components/write/MediaEmbedModal.tsx              the pop-up's settings
//   src/components/write/toolbar/toolbarButtons.tsx       the toolbar button
//   src/components/write/toolbar/StickyToolbar.tsx        the button's callback
//   src/components/magazine/MagazineIssue.tsx             left out of the magazine
//   src/components/magazine/book/MagazineBook.tsx         left out of the book
//   src/lib/tiptap-to-docx.ts                             Word export (./docx)
//
// Turning it off: NEXT_PUBLIC_ANTENNA_ENABLED=false (and redeploy). The
// toolbar button and paste stop offering it; pieces keep their stories but
// readers see nothing, and the editor shows a placeholder the writer can
// delete.
//
// Removing it: delete this folder, then remove the lines marked
// `integration: antenna` in the files above and in .env.example.
// Pieces that hold a story keep `<div data-antenna-embed …>` in their
// content; without the embed it's skipped when shown, so nothing breaks
// (search Piece.currentContent for "data-antenna-embed" to find them).

export { ANTENNA_ENABLED, ANTENNA_URL } from "./config";
export { parseAntennaStory, type AntennaStory } from "./story";
export { Antenna, ANTENNA_NODE } from "./extension";
export { antennaToolbarButtons } from "./toolbar";
export { antennaEmbedConfig } from "./embedModal";
export { antennaPasteLink } from "./paste";
export { default as AntennaMark } from "./AntennaMark";
