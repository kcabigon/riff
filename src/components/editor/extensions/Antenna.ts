import { Node } from "@tiptap/core";
import {
  ANTENNA_OPEN_EVENT,
  antennaCoverUrl,
  antennaDisplayUrl,
  parseAntennaStory,
  type AntennaOpenDetail,
} from "@/lib/antenna";

export interface AntennaOptions {
  /**
   * Show the story as a link instead of its cover: for places that can't
   * play it (the magazine)
   */
  asLink: boolean;
}

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    antenna: {
      setAntennaEmbed: (options: { story: string }) => ReturnType;
    };
  }
}

/**
 * An Antenna story in a piece. The piece stores the story's link
 * (`<antenna>/<username>/<slug>`); the saved HTML carries the cover player
 * as an iframe, so places that read the HTML as it is (email drops iframes,
 * Word export writes the link) treat it like the other embeds.
 *
 * On the page it shows Antenna's cover player, 16:9 at the column's width.
 * Riff can't see taps inside another site's frame, so in a read-only piece a
 * transparent button lies over the cover and asks the page's
 * AntennaStoryLayer to play the story full screen. In the editor the cover
 * is shown but not tappable: a click selects it, like the other embeds.
 */
export const Antenna = Node.create<AntennaOptions>({
  name: "antenna",

  group: "block",

  atom: true,

  addOptions() {
    return { asLink: false };
  },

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
          const story = parseAntennaStory(
            (el as HTMLElement).getAttribute("data-story")
          );
          return story ? { story: story.url } : false;
        },
      },
    ];
  },

  renderHTML({ node }) {
    const story = parseAntennaStory(node.attrs.story);
    if (!story) return ["div", { "data-antenna-embed": "" }];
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
    const asLink = this.options.asLink;
    return ({ node, editor }) => {
      const story = parseAntennaStory(node.attrs.story);

      if (!story) {
        const dom = document.createElement("div");
        dom.setAttribute("data-antenna-embed", "");
        return { dom };
      }

      if (asLink) {
        // A plain paragraph, so the magazine sets it like text
        const dom = document.createElement("p");
        dom.setAttribute("data-antenna-link", "");
        dom.append("Read with Antenna: ");
        const link = document.createElement("a");
        link.href = story.url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = antennaDisplayUrl(story);
        dom.append(link);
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
        window.dispatchEvent(
          new CustomEvent<AntennaOpenDetail>(ANTENNA_OPEN_EVENT, {
            detail: { story },
          })
        );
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
