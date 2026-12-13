"use client";

// integration: antenna

import { useEffect, useRef } from "react";
import type { Editor } from "@tiptap/react";
import { ANTENNA_ENABLED } from "./config";
import { ANTENNA_NODE } from "./extension";
import { parseAntennaStory } from "./story";

/**
 * Coming back from Antenna. After publishing a story made with "Create
 * Antenna", Antenna's "Add to your Riff piece" opens
 * `/write/<pieceId>?antenna=<the story's link>` (the handoff contract,
 * handoff.ts). On the write page, once the editor is ready: if it's a story
 * link on this Riff's Antenna, put the story at the top of the piece (once:
 * not again when the piece already has it), then drop the parameter from the
 * address. Autosave keeps it like any other edit.
 */
export function useAntennaReturn(editor: Editor | null) {
  const handled = useRef(false);

  useEffect(() => {
    if (!editor || handled.current) return;
    handled.current = true;

    const url = new URL(window.location.href);
    const link = url.searchParams.get("antenna");
    if (link === null) return;

    url.searchParams.delete("antenna");
    window.history.replaceState(
      window.history.state,
      "",
      url.pathname + url.search + url.hash
    );

    const story = ANTENNA_ENABLED ? parseAntennaStory(link) : null;
    if (!story) return;

    let alreadyThere = false;
    editor.state.doc.descendants((node) => {
      if (node.type.name === ANTENNA_NODE && node.attrs.story === story.url)
        alreadyThere = true;
      return !alreadyThere;
    });
    if (alreadyThere) return;

    editor
      .chain()
      .insertContentAt(0, { type: ANTENNA_NODE, attrs: { story: story.url } })
      .run();
  }, [editor]);
}
