// integration: antenna

import { Node } from "@tiptap/core";
import { ANTENNA_ENABLED } from "./config";
import { openAntennaStory } from "./open";
import { antennaCoverUrl, parseAntennaStory, readStoredStory } from "./story";
import "./antenna.css";

/** The embed's name in a piece's content (for leaving it out, e.g. the magazine). */
export const ANTENNA_NODE = "antenna";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    antenna: {
      setAntennaEmbed: (options: { story: string }) => ReturnType;
    };
  }
}

/**
 * An Antenna story in a piece. The piece stores the story's link
 * (`<antenna>/@<username>/<slug>`); the saved HTML carries the cover player
 * as an iframe, so places that read the HTML as it is (email drops iframes,
 * Word export writes the link) treat it like the other embeds.
 *
 * On the page it shows Antenna's cover player, 16:9 at the column's width.
 * Riff can't see taps inside another site's frame, so in a read-only piece a
 * transparent button lies over the cover and plays the story over the page
 * (openAntennaStory). In the editor the cover is shown but not tappable: a
 * click selects it, like the other embeds. The magazine leaves it out.
 *
 * Turned off (ANTENNA_ENABLED), the embed still loads and saves, so pieces
 * keep their stories: readers see nothing, and the editor shows a quiet
 * placeholder the writer can delete.
 */
export const Antenna = Node.create({
  name: ANTENNA_NODE,

  group: "block",

  atom: true,

  addAttributes() {
    return {
      story: { default: null },
    };
  },

  parseHTML() {
    return [
      {
        tag: "div[data-antenna-embed]",
        getAttrs: (el) => {
          // Kept whatever Antenna it's on, so saving never drops it
          const story = readStoredStory(
            (el as HTMLElement).getAttribute("data-story")
          );
          return story ? { story: story.url } : false;
        },
      },
    ];
  },

  renderHTML({ node }) {
    const story = readStoredStory(node.attrs.story);
    if (!story) return ["div", { "data-antenna-embed": "" }];
    // A story on another Antenna keeps its link but gets no frame: Riff only
    // frames its own Antenna
    if (!story.current)
      return ["div", { "data-antenna-embed": "", "data-story": story.url }];
    return [
      "div",
      { "data-antenna-embed": "", "data-story": story.url },
      [
        "iframe",
        {
          src: antennaCoverUrl(story),
          title: "Antenna story",
          loading: "lazy",
          frameborder: "0",
        },
      ],
    ];
  },

  addNodeView() {
    return ({ node, editor }) => {
      const story = readStoredStory(node.attrs.story);

      // Not shown: Antenna is off, or the story is on another Antenna (e.g.
      // added on staging, opened locally). Readers see nothing; the writer
      // sees a placeholder, and the story stays in the piece unless deleted.
      if (!story || !ANTENNA_ENABLED || !story.current) {
        const dom = document.createElement("div");
        dom.setAttribute("data-antenna-embed", "");
        if (story && editor.isEditable) {
          dom.className = "antenna-embed-off";
          dom.textContent = !ANTENNA_ENABLED
            ? "Antenna story (Antenna is turned off)"
            : `Antenna story from another Antenna: ${story.url.replace(/^https?:\/\//, "")}`;
        } else {
          dom.hidden = true;
        }
        return { dom, ignoreMutation: () => true };
      }

      const dom = document.createElement("div");
      dom.className = "antenna-embed";
      dom.setAttribute("data-antenna-embed", "");
      dom.setAttribute("data-story", story.url);

      const frame = document.createElement("iframe");
      frame.src = antennaCoverUrl(story);
      frame.title = "Antenna story cover";
      frame.loading = "lazy";
      frame.tabIndex = -1;
      dom.append(frame);

      if (editor.isEditable) {
        // Catches clicks the frame would swallow, so ProseMirror can select
        // the embed (to delete or move it)
        const shield = document.createElement("div");
        shield.className = "antenna-embed-cover";
        dom.append(shield);
        return { dom, ignoreMutation: () => true };
      }

      const button = document.createElement("button");
      button.type = "button";
      button.className = "antenna-embed-cover";
      button.setAttribute("aria-label", "Read with Antenna");
      button.addEventListener("click", () => {
        openAntennaStory(story);
      });
      dom.append(button);

      return {
        dom,
        ignoreMutation: () => true,
        // The button's own clicks; ProseMirror leaves them alone
        stopEvent: (event) => event.target === button,
      };
    };
  },

  addCommands() {
    return {
      setAntennaEmbed:
        (options: { story: string }) =>
        ({ commands }) => {
          const story = parseAntennaStory(options.story);
          if (!story) return false;
          return commands.insertContent({
            type: this.name,
            attrs: { story: story.url },
          });
        },
    };
  },
});
