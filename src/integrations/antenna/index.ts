// integration: antenna
//
// Antenna (antenna.page) turns writing into scored, cinematic stories. Riff
// pieces can embed a Live Antenna story: the writer pastes its link or uses
// the toolbar's Antenna button, and readers tap its moving cover to play it
// over the piece. "Create Antenna" (a finished piece's menu on Home and the author's profile)
// hands a piece to Antenna to make one; Antenna sends the writer back with
// the story to put in the piece (handoff.ts has the contract).
// ARCHITECTURE.md → "Antenna" describes it in full.
//
// Everything that's only about Antenna lives in this folder. Riff imports it
// in these places only, each marked `integration: antenna` (search for that
// to find them all):
//
//   src/components/editor/extensions/sharedExtensions.ts  registers the embed
//   src/components/write/WritePage.tsx                    paste, pop-up, insert,
//                                                         back from Antenna (fallback)
//   src/components/profile/tabs/PiecesGrid.tsx            "Create Antenna" (profile)
//   src/app/home/MyRiffsClient.tsx                        "Create Antenna" (Home)
//   src/lib/home-data.ts, src/app/profile/[userId]/page.tsx which pieces get it
//                                                         (./eligibility)
//   src/app/write/[pieceId]/page.tsx                      back from Antenna: adds
//                                                         the story (./server)
//   src/app/api/antenna/ticket/route.ts                   the ticket (./server)
//   src/app/api/antenna/piece/route.ts                    the export (./server)
//   src/components/write/MediaEmbedModal.tsx              the pop-up's settings
//   src/components/write/toolbar/toolbarButtons.tsx       the toolbar button
//   src/components/write/toolbar/StickyToolbar.tsx        the button's callback
//   src/components/magazine/MagazineIssue.tsx             left out of the magazine
//   src/components/magazine/book/MagazineBook.tsx         left out of the book
//   src/lib/tiptap-to-docx.ts                             Word export (./docx)
//
// Turning it off: NEXT_PUBLIC_ANTENNA_ENABLED=false (and redeploy). The
// toolbar button, paste and "Create Antenna" stop offering it, and both API
// routes answer 404; pieces keep their stories but
// readers see nothing, and the editor shows a placeholder the writer can
// delete.
//
// Removing it: delete this folder and src/app/api/antenna/, then remove the
// lines marked `integration: antenna` in the files above and in
// .env.example.
// Pieces that hold a story keep `<div data-antenna-embed …>` in their
// content; without the embed it's skipped when shown, so nothing breaks
// (search Piece.currentContent for "data-antenna-embed" to find them).

export { ANTENNA_ENABLED, ANTENNA_URL } from "./config";
export { parseAntennaStory, type AntennaStory } from "./story";
export { Antenna, ANTENNA_NODE } from "./extension";
export { antennaToolbarButtons } from "./toolbar";
export { antennaEmbedConfig } from "./embedModal";
export { antennaPasteLink } from "./paste";
export { useAntennaReturn } from "./useAntennaReturn";
export { useCreateAntenna } from "./useCreateAntenna";
export { default as AntennaMark } from "./AntennaMark";
