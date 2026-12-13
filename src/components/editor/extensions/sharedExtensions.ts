import StarterKit from "@tiptap/starter-kit";
import Link from "@tiptap/extension-link";
import TextAlign from "@tiptap/extension-text-align";
import Underline from "@tiptap/extension-underline";
import { RiffImage, RIFF_IMAGE_OPTIONS } from "./RiffImage";
import Youtube from "@tiptap/extension-youtube";
import { TextStyle } from "@tiptap/extension-text-style";
import { FontFamily } from "@tiptap/extension-font-family";
import { Spotify } from "@/components/editor/extensions/Spotify";
import { Indent } from "@/components/editor/extensions/Indent";
// integration: antenna
import { Antenna } from "@/integrations/antenna";

/**
 * Shared Tiptap extensions used by both the write page (editable)
 * and the read page (read-only). Ensures pixel-perfect fidelity.
 *
 * Note: The write page extends RiffImage with addNodeView() for resize handles
 * and the caption box. The read page uses RiffImage as-is since it's not editable.
 */
export function getSharedExtensions({
  exclude = [],
}: {
  // Extensions to leave out, by name. The magazine leaves out Antenna
  // stories (a different way to present the same pieces). Content using a
  // left-out embed isn't parsed, so the piece reads as if it had none.
  exclude?: string[];
} = {}) {
  const extensions = [
    StarterKit.configure({
      heading: { levels: [1, 2, 3] },
    }),
    // parseHTML recognizes <span data-link> — the write editor serializes links this way
    // so that tapping/clicking a link in edit mode never navigates (LinkPopover handles that).
    // The read page receives the same HTML from the DB so needs to parse it too.
    Link.extend({
      parseHTML() {
        return [
          ...(this.parent?.() ?? []),
          {
            tag: "span[data-link]",
            getAttrs: (node) => ({
              href: (node as HTMLElement).getAttribute("data-link"),
            }),
          },
        ];
      },
    }).configure({ openOnClick: true }),
    TextAlign.configure({ types: ["heading", "paragraph"] }),
    Underline,
    // Font picker: TextStyle stores the chosen typeface as an inline
    // <span style="font-family: …"> mark, so it persists in the saved HTML
    // and renders identically on the read page (which uses these same extensions).
    TextStyle,
    FontFamily.configure({ types: ["textStyle"] }),
    RiffImage.configure(RIFF_IMAGE_OPTIONS),
    Youtube.configure({
      controls: true,
      nocookie: true,
      inline: false,
      HTMLAttributes: { class: "youtube-video" },
    }),
    Spotify.configure({
      HTMLAttributes: { style: "border-radius:12px" },
    }),
    // integration: antenna
    Antenna,
    Indent,
  ];
  return exclude.length
    ? extensions.filter((extension) => !exclude.includes(extension.name))
    : extensions;
}
