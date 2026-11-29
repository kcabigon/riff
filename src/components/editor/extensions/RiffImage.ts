import Image from "@tiptap/extension-image";
import { mergeAttributes } from "@tiptap/core";

export const IMAGE_CAPTION_MAX_LENGTH = 300;

// A captioned image is saved as <figure><img><figcaption></figure>; an image
// without a caption stays a bare <img>, so older pieces save exactly as before.
// Each attribute reads from the <img>, whichever of the two it was saved as.
function imgOf(element: HTMLElement): HTMLElement | null {
  return element.tagName === "FIGURE" ? element.querySelector("img") : element;
}

/**
 * The image node used by the write, read and public pages. The write page
 * adds a node view on top (resize handle + caption box); the HTML it saves
 * comes from here either way.
 */
export const RiffImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      src: {
        default: null,
        parseHTML: (element) => imgOf(element)?.getAttribute("src") ?? null,
      },
      alt: {
        default: null,
        parseHTML: (element) => imgOf(element)?.getAttribute("alt") ?? null,
      },
      title: {
        default: null,
        parseHTML: (element) => imgOf(element)?.getAttribute("title") ?? null,
      },
      width: {
        default: null,
        renderHTML: (attributes) => {
          if (!attributes.width) return {};
          return { style: `width: ${attributes.width}` };
        },
        parseHTML: (element) => imgOf(element)?.style.width || null,
      },
      textAlign: {
        default: "center",
        renderHTML: (attributes) => {
          return { "data-align": attributes.textAlign };
        },
        parseHTML: (element) => element.getAttribute("data-align") || "center",
      },
      caption: {
        default: null,
        // Rendered as a <figcaption> in renderHTML below, not as an attribute
        renderHTML: () => ({}),
        parseHTML: (element) =>
          element.tagName === "FIGURE"
            ? element.querySelector("figcaption")?.textContent?.trim() || null
            : null,
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: "figure[data-image]",
        // Only a figure that still holds a real image is an image. Pasting
        // strips <img> tags, which would otherwise leave an empty, src-less image.
        getAttrs: (element) => {
          const src = (element as HTMLElement)
            .querySelector("img[src]")
            ?.getAttribute("src");
          return src && !src.startsWith("data:") ? null : false;
        },
      },
      { tag: 'img[src]:not([src^="data:"])' },
    ];
  },

  renderHTML({ node, HTMLAttributes }) {
    const caption = (node.attrs.caption as string | null)?.trim();
    const img = mergeAttributes(this.options.HTMLAttributes, HTMLAttributes);
    if (!caption) return ["img", img];

    // No alt copy of the caption: the <figcaption> already labels the image
    return [
      "figure",
      { "data-image": "", "data-align": node.attrs.textAlign },
      ["img", img],
      ["figcaption", {}, caption],
    ];
  },
});

// Pass to .configure() wherever RiffImage is used (configure last, after any .extend())
export const RIFF_IMAGE_OPTIONS = { inline: false, allowBase64: false };
