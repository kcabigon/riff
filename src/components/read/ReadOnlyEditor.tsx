"use client";

import { useRef, useEffect, useCallback } from "react";
import { useEditor, EditorContent, Extension } from "@tiptap/react";
import { NodeSelection, Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { getSharedExtensions } from "@/components/editor/extensions/sharedExtensions";
import { LeadParagraph } from "./leadParagraph";
import "@/app/write/[pieceId]/editor.css";
import {
  imageStackIndex,
  LONGEST_MOTION_MS,
  MOTION_STAGGER_MS,
  motionMs,
  type StickerItem,
} from "@/lib/reactions";

// Comment highlights are drawn as ProseMirror decorations, so the editor
// renders the <mark> elements itself. Wrapping text in marks by hand swapped
// out text nodes ProseMirror still pointed at, and its next selection sync
// then cancelled the reader's click-and-drag in that paragraph.
const commentHighlightsKey = new PluginKey<DecorationSet>("commentHighlights");

const CommentHighlights = Extension.create({
  name: "commentHighlights",
  addProseMirrorPlugins() {
    return [
      new Plugin<DecorationSet>({
        key: commentHighlightsKey,
        state: {
          init: () => DecorationSet.empty,
          apply: (tr, old) =>
            tr.getMeta(commentHighlightsKey) ?? old.map(tr.mapping, tr.doc),
        },
        props: {
          decorations: (state) => commentHighlightsKey.getState(state),
        },
      }),
    ];
  },
});

interface CommentData {
  id: string;
  selectionStart: number | null;
  selectionEnd: number | null;
  selectedText: string;
  authorId: string;
}

// Design system colors for per-author highlights
const AUTHOR_COLORS = [
  "#01EFFC", // cyan
  "#00FF66", // green
  "#EECF01", // yellow
  "#FF6B35", // orange
  "#C01582", // pink
  "#955CB5", // purple
];

function hexToRgba(hex: string, alpha: number): string {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

export { AUTHOR_COLORS };

// How long a sticker's motion can still be running: the longest motion,
// after the second emoji's stagger. Highlights get redrawn whenever comments
// change, e.g. when a reaction finishes saving, so a motion in progress
// resumes where it was instead of cutting off.
const STICKER_MOTION_WINDOW_MS = LONGEST_MOTION_MS + MOTION_STAGGER_MS * 2;

interface StickerMotion {
  // null: every emoji on the sticker, one after another (passage selected);
  // otherwise just these (a reaction you added)
  keys: string[] | null;
  at: number;
}

// ProseMirror's MutationObserver can fire at any point after surroundContents
// splits text nodes and attempt to restore its stored selection onto an offset
// that no longer exists, producing an IndexSizeError. It goes through multiple
// Selection/Range methods, so patch all of them once at module load.
// Highlights are decorations now and no longer split text nodes, so this is
// likely unneeded; it stays until that's confirmed on mobile.
if (typeof window !== "undefined") {
  function swallowIndexSizeError(fn: () => void) {
    try {
      fn();
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "IndexSizeError")) throw e;
    }
  }

  const _origCollapse = Selection.prototype.collapse;
  Selection.prototype.collapse = function (node: Node | null, offset?: number) {
    swallowIndexSizeError(() => _origCollapse.call(this, node, offset));
  };

  const _origSetStart = Range.prototype.setStart;
  Range.prototype.setStart = function (node: Node, offset: number) {
    swallowIndexSizeError(() => _origSetStart.call(this, node, offset));
  };

  const _origSetEnd = Range.prototype.setEnd;
  Range.prototype.setEnd = function (node: Node, offset: number) {
    swallowIndexSizeError(() => _origSetEnd.call(this, node, offset));
  };
}

export function buildAuthorColorMap(
  comments: { authorId: string }[]
): Record<string, string> {
  const map: Record<string, string> = {};
  const seen: string[] = [];
  for (const c of comments) {
    if (!map[c.authorId]) {
      seen.push(c.authorId);
      map[c.authorId] = AUTHOR_COLORS[(seen.length - 1) % AUTHOR_COLORS.length];
    }
  }
  return map;
}

interface PendingSelection {
  text: string;
  start: number;
  end: number;
  rect: DOMRect;
}

interface ReadOnlyEditorProps {
  content: string;
  // Editor extensions to leave out, by name (see PieceReader)
  excludeExtensions?: string[];
  comments: CommentData[];
  isRiffMode: boolean;
  activeHighlightIds: string[];
  pendingSelection: PendingSelection | null;
  currentUserId?: string;
  onSelection: (selection: PendingSelection) => void;
  onHighlightClick: (commentIds: string[]) => void;
  onClearHighlight?: () => void;
  onImageComment?: (
    rect: DOMRect,
    selectionStart: number,
    selectionEnd: number
  ) => void;
  onEditorReady?: () => void;
  // Reaction passages (by their highlight's comment id) → the reactions its
  // sticker shows at the end of the passage
  reactionStickers?: Record<string, StickerItem[]>;
  // Bring a passage's sticker alive when it's selected. Off on mobile, where
  // the comment modal that opens has the moment instead.
  animateStickersOnSelect?: boolean;
  // A reaction you just added: its sticker plays that emotion
  celebrate?: { id: string; key: string; at: number } | null;
  // Told which passages (by highlight id) got a sticker on each redraw
  onStickersDrawn?: (ids: string[]) => void;
}

function getCharOffset(root: HTMLElement, node: Node, offset: number): number {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let total = 0;
  while (walker.nextNode()) {
    if (walker.currentNode === node) return total + offset;
    total += (walker.currentNode.textContent || "").length;
  }
  return total;
}

function buildTextNodeMap(root: Element) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes: { node: Text; start: number; end: number }[] = [];
  let offset = 0;
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    const len = (node.textContent || "").length;
    nodes.push({ node, start: offset, end: offset + len });
    offset += len;
  }
  return nodes;
}

// Groups every <img> in the editor by the length of all text before it, in
// document order. Stacked images with no text between them share one group so
// each gets a distinct stackIndex (0, 1, 2…).
function buildImageGroups(
  root: Element,
  textNodes = buildTextNodeMap(root)
): { offset: number; imgs: HTMLElement[] }[] {
  const images = root.querySelectorAll("img");
  const groups: { offset: number; imgs: HTMLElement[] }[] = [];
  for (const img of images) {
    let offset = 0;
    for (const tn of textNodes) {
      if (
        img.compareDocumentPosition(tn.node) & Node.DOCUMENT_POSITION_FOLLOWING
      ) {
        break;
      }
      offset = tn.end;
    }
    const last = groups[groups.length - 1];
    if (last && last.offset === offset) {
      last.imgs.push(img as HTMLElement);
    } else {
      groups.push({ offset, imgs: [img as HTMLElement] });
    }
  }
  return groups;
}

// Anchor for an image: selectionStart is the text length before it, and
// selectionEnd = selectionStart + stackIndex among stacked images sharing that
// offset (0 for the first/only image, matching legacy rows).
function getImageAnchor(
  root: Element,
  img: Element
): { start: number; end: number } {
  const groups = buildImageGroups(root);
  for (const group of groups) {
    const idx = group.imgs.indexOf(img as HTMLElement);
    if (idx !== -1) {
      return { start: group.offset, end: group.offset + idx };
    }
  }
  return { start: 0, end: 0 };
}

// A captioned image and its caption count as one thing to comment on: the
// caption's <img>, or null when the node isn't inside a caption.
function captionImage(node: Node | null): HTMLImageElement | null {
  const el = node instanceof Element ? node : node?.parentElement;
  return (
    el?.closest("figcaption")?.closest("figure")?.querySelector("img") ?? null
  );
}

export default function ReadOnlyEditor({
  content,
  excludeExtensions,
  comments,
  isRiffMode,
  activeHighlightIds,
  pendingSelection,
  currentUserId,
  onSelection,
  onHighlightClick,
  onClearHighlight,
  onImageComment,
  onEditorReady,
  reactionStickers,
  animateStickersOnSelect = true,
  celebrate,
  onStickersDrawn,
}: ReadOnlyEditorProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  // Holds image reaction stickers, over the editor
  const overlayRef = useRef<HTMLDivElement>(null);
  const imageStickersRef = useRef<{ chip: HTMLElement; img: HTMLElement }[]>(
    []
  );

  // Tell the parent which passages got a sticker, only when that changes, so
  // a parent that re-renders on it can't loop with this redraw
  const reportedStickersRef = useRef<string[] | null>(null);
  const reportStickers = useCallback(
    (ids: string[]) => {
      const prev = reportedStickersRef.current;
      if (
        prev &&
        prev.length === ids.length &&
        prev.every((id, i) => id === ids[i])
      )
        return;
      reportedStickersRef.current = ids;
      onStickersDrawn?.(ids);
    },
    [onStickersDrawn]
  );

  // Pin each image reaction sticker to its image's top-right corner. Images
  // change size as they load and as the window resizes, so this reruns then.
  const placeImageStickers = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;
    const box = container.getBoundingClientRect();
    for (const { chip, img } of imageStickersRef.current) {
      const rect = img.getBoundingClientRect();
      chip.style.left = `${rect.right - box.left}px`;
      chip.style.top = `${rect.top - box.top}px`;
      chip.style.display = rect.width > 0 ? "" : "none";
    }
  }, []);
  // Which highlights were active last time the highlights were drawn, so a
  // sticker only comes alive when its passage is newly selected, not every
  // time the highlights are redrawn
  const prevActiveIdsRef = useRef<string[]>([]);
  // Sticker motions in progress, by highlight id
  const stickerMotionsRef = useRef<Map<string, StickerMotion>>(new Map());

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      ...getSharedExtensions({ exclude: excludeExtensions }),
      CommentHighlights,
      LeadParagraph,
    ],
    content,
    editable: false,
  });

  // Fire onEditorReady once when Tiptap finishes initializing.
  // Used by ReadPageLayout to defer riff mode activation until the editor
  // is ready, so marks are always in the DOM before the sidebar mounts.
  const editorReadyFiredRef = useRef(false);
  useEffect(() => {
    if (editor && !editorReadyFiredRef.current) {
      editorReadyFiredRef.current = true;
      onEditorReady?.();
    }
  }, [editor, onEditorReady]);

  // Draw comment highlights (decorations) and image comment outlines
  useEffect(() => {
    if (!editor || !containerRef.current) return;

    const proseMirror = containerRef.current.querySelector(".ProseMirror");
    if (!proseMirror) return;

    // Preserve scroll position while highlights and outlines redraw
    const scrollY = window.scrollY;

    // Hand ProseMirror the highlight decorations to draw (none clears them)
    const decorations: Decoration[] = [];
    const applyDecorations = () => {
      if (editor.isDestroyed) return;
      editor.view.dispatch(
        editor.state.tr.setMeta(
          commentHighlightsKey,
          DecorationSet.create(editor.state.doc, decorations)
        )
      );
    };

    // Image reaction stickers are redrawn from scratch each time
    const overlay = overlayRef.current;
    overlay?.replaceChildren();
    const imageStickers: { chip: HTMLElement; img: HTMLElement }[] = [];
    imageStickersRef.current = imageStickers;

    // Reset image comment styles
    proseMirror
      .querySelectorAll("img[data-comment-id], img[data-comment-ids]")
      .forEach((img) => {
        const el = img as HTMLElement;
        el.removeAttribute("data-comment-id");
        el.removeAttribute("data-comment-ids");
        el.removeAttribute("data-comment-active");
        el.style.outline = "";
        el.style.outlineOffset = "";
        el.style.cursor = "";
      });

    if (!isRiffMode) {
      applyDecorations();
      reportStickers([]);
      return;
    }

    // Build author → color map
    const authorColors = buildAuthorColorMap(comments);

    // Build all items to highlight: existing comments + pending selection
    const allHighlights: {
      id: string;
      selectedText: string;
      selectionStart: number;
      selectionEnd: number | null;
      isActive: boolean;
      isPending: boolean;
      color: string;
    }[] = comments
      .filter((c) => c.selectedText && c.selectionStart != null)
      .map((c) => ({
        id: c.id,
        selectedText: c.selectedText,
        selectionStart: c.selectionStart!,
        selectionEnd: c.selectionEnd ?? null,
        isActive: activeHighlightIds.includes(c.id),
        isPending: false,
        color: authorColors[c.authorId] || AUTHOR_COLORS[0],
      }));

    // Add pending selection as a temporary highlight
    if (
      pendingSelection &&
      pendingSelection.text &&
      pendingSelection.start >= 0
    ) {
      // Use current user's color, or next available color if they haven't commented yet
      const pendingColor =
        currentUserId && authorColors[currentUserId]
          ? authorColors[currentUserId]
          : AUTHOR_COLORS[
              Object.keys(authorColors).length % AUTHOR_COLORS.length
            ];

      allHighlights.push({
        id: "__pending__",
        selectedText: pendingSelection.text,
        selectionStart: pendingSelection.start,
        selectionEnd: pendingSelection.end,
        isActive: false,
        isPending: true,
        color: pendingColor,
      });
    }

    if (allHighlights.length === 0) {
      applyDecorations();
      reportStickers([]);
      return;
    }

    // Back to front, the order highlights have always been built in
    const sorted = [...allHighlights].sort(
      (a, b) => b.selectionStart - a.selectionStart
    );

    const outlineImage = (
      img: HTMLElement,
      highlight: (typeof allHighlights)[number]
    ) => {
      const prevIds = img.getAttribute("data-comment-ids");
      const idList = prevIds ? prevIds.split(" ") : [];
      if (!idList.includes(highlight.id)) {
        idList.push(highlight.id);
        img.setAttribute("data-comment-ids", idList.join(" "));
      }
      const alreadyPriority =
        img.getAttribute("data-comment-active") === "true";
      const isPriority = highlight.isActive || highlight.isPending;
      if (isPriority || !alreadyPriority) {
        img.setAttribute("data-comment-id", highlight.id);
        if (isPriority) img.setAttribute("data-comment-active", "true");
        img.style.outline = `3px solid ${isPriority ? highlight.color : hexToRgba(highlight.color, 0.5)}`;
        img.style.outlineOffset = "2px";
        img.style.cursor = "pointer";
      }
    };
    const stickerAnchors = new Map<
      string,
      { pos: number; background: string }
    >();
    const captionComments: {
      img: HTMLImageElement;
      highlight: (typeof allHighlights)[number];
    }[] = [];

    // Decorations don't change the page text, so one map serves every highlight
    const textNodes = buildTextNodeMap(proseMirror);
    const fullText = textNodes.map((t) => t.node.textContent).join("");

    for (const highlight of sorted) {
      // Try exact position first, then nearby window, then full search as last resort
      let idx = -1;
      const text = highlight.selectedText;
      const pos = highlight.selectionStart;

      // 1. Exact match at stored position
      if (fullText.substring(pos, pos + text.length) === text) {
        idx = pos;
      }
      // 2. Small window around stored position (handles minor drift)
      if (idx === -1) {
        const windowStart = Math.max(0, pos - 30);
        const windowEnd = Math.min(fullText.length, pos + text.length + 30);
        const window = fullText.substring(windowStart, windowEnd);
        const windowIdx = window.indexOf(text);
        if (windowIdx !== -1) {
          idx = windowStart + windowIdx;
        }
      }
      // 3. Full document search — only if text is unique
      if (idx === -1) {
        const firstIdx = fullText.indexOf(text);
        if (firstIdx !== -1 && fullText.indexOf(text, firstIdx + 1) === -1) {
          idx = firstIdx;
        }
      }
      if (idx === -1) continue;

      const selStart = idx;
      const selEnd = idx + highlight.selectedText.length;

      const background =
        highlight.isActive || highlight.isPending
          ? hexToRgba(highlight.color, 0.4)
          : hexToRgba(highlight.color, 0.2);

      // Highlight each overlapping text node's share of the range
      let marked = false;
      let inCaptionOf: HTMLImageElement | null = null;
      for (const tn of textNodes) {
        if (tn.end <= selStart || tn.start >= selEnd) continue;

        const nodeStart = Math.max(0, selStart - tn.start);
        const nodeEnd = Math.min(
          (tn.node.textContent || "").length,
          selEnd - tn.start
        );
        if (nodeStart >= nodeEnd) continue;

        // Caption text belongs to its image, which has no text positions
        // inside it to decorate; image comments outline the image instead
        const capImg = captionImage(tn.node);
        if (capImg) {
          inCaptionOf = capImg;
          continue;
        }

        try {
          const from = editor.view.posAtDOM(tn.node, nodeStart);
          const to = editor.view.posAtDOM(tn.node, nodeEnd);
          if (from >= to) continue;
          decorations.push(
            Decoration.inline(from, to, {
              nodeName: "mark",
              "data-comment-id": highlight.id,
              style: `background: ${background}; cursor: pointer; padding: 0; transition: background 0.15s ease;`,
            })
          );
          marked = true;
          // Where this passage's reaction sticker goes: the end of its last
          // highlighted stretch, on the same highlight color
          const anchor = stickerAnchors.get(highlight.id);
          if (!anchor || to > anchor.pos) {
            stickerAnchors.set(highlight.id, { pos: to, background });
          }
        } catch {
          // posAtDOM throws for a node outside the document; skip it
          continue;
        }
      }

      // A comment made on caption words before captions counted as their
      // image: outline the image, so it still has a place on the page
      if (!marked && inCaptionOf) {
        captionComments.push({ img: inCaptionOf, highlight });
      }
    }

    // Reaction stickers: the passage's emoji sit at the end of its last
    // highlight, on the highlight color. Empty spans whose emoji CSS draws
    // from data attributes (.reaction-sticker in reactions.css): no text, so
    // selection offsets, anchoring and copy/paste never see them. They're
    // ProseMirror widget decorations, like the highlights, so the editor
    // draws them itself. Clicks are handled below. When a passage is newly
    // selected, each of its emoji moves like its emotion, one after another.
    const now = Date.now();
    const motions = stickerMotionsRef.current;
    for (const [id, motion] of motions) {
      if (now - motion.at > STICKER_MOTION_WINDOW_MS) motions.delete(id);
    }
    const newlyActive = activeHighlightIds.filter(
      (id) => !prevActiveIdsRef.current.includes(id)
    );
    prevActiveIdsRef.current = activeHighlightIds;
    if (animateStickersOnSelect) {
      for (const id of newlyActive) motions.set(id, { keys: null, at: now });
    }
    // Set on every redraw while it lasts, so it follows the reaction when its
    // saved id replaces the temporary one
    if (celebrate && now - celebrate.at < STICKER_MOTION_WINDOW_MS) {
      motions.set(celebrate.id, { keys: [celebrate.key], at: celebrate.at });
    }
    // One sticker's element: its first two emoji (moving if their motion is
    // under way), then "+N" for the rest
    const buildSticker = (id: string, items: StickerItem[]) => {
      const sticker = document.createElement("span");
      sticker.className = "reaction-sticker";
      sticker.setAttribute("data-reaction-sticker-for", id);
      sticker.setAttribute("aria-hidden", "true");

      const motion = motions.get(id);
      items.slice(0, 2).forEach((item, index) => {
        const glyph = document.createElement("span");
        const animate =
          motion && (motion.keys === null || motion.keys.includes(item.key));
        glyph.className = animate
          ? `sticker-emoji reaction-motion-${item.key}`
          : "sticker-emoji";
        if (motion && animate) {
          // A negative delay picks the motion up where a redraw left it
          const start = motion.keys === null ? index * MOTION_STAGGER_MS : 0;
          const delay = `${start - (now - motion.at)}ms`;
          glyph.style.animationDelay = delay;
          glyph.style.setProperty("--motion-delay", delay);
          glyph.style.setProperty("--motion-ms", `${motionMs(item.key)}ms`);
        }
        // Craft's sparkle and hand move separately
        const parts =
          item.key === "craft"
            ? [
                ["craft-sparkle", "✨"],
                ["craft-hand", item.emoji.slice("✨".length)],
              ]
            : [["", item.emoji]];
        for (const [className, text] of parts) {
          const part = document.createElement("span");
          if (className) part.className = className;
          part.setAttribute("data-glyph", text);
          glyph.appendChild(part);
        }
        sticker.appendChild(glyph);
      });
      if (items.length > 2) {
        const more = document.createElement("span");
        more.className = "sticker-more";
        more.setAttribute("data-glyph", `+${items.length - 2}`);
        sticker.appendChild(more);
      }
      return sticker;
    };

    // Which passages got a sticker, so the margin knows which reaction rows
    // it can leave to the text
    const drawnStickerIds: string[] = [];

    if (reactionStickers) {
      for (const [id, items] of Object.entries(reactionStickers)) {
        if (items.length === 0) continue;
        const anchor = stickerAnchors.get(id);
        if (!anchor) continue;
        // The wrapper carries the highlight color, so it runs behind the
        // sticker (and its left margin) as it did inside the <mark>
        const wrapper = document.createElement("span");
        wrapper.style.background = anchor.background;
        wrapper.appendChild(buildSticker(id, items));
        // side -1: it belongs to the passage before it
        decorations.push(
          Decoration.widget(anchor.pos, wrapper, {
            side: -1,
            ignoreSelection: true,
          })
        );
        drawnStickerIds.push(id);
      }
    }

    applyDecorations();

    // Image comments by highlight id → the image they outline
    const imageOf = new Map<string, HTMLElement>();
    for (const { img, highlight } of captionComments) {
      outlineImage(img, highlight);
      imageOf.set(highlight.id, img);
    }

    // Highlight images that have comments, matching stacked images by stackIndex.
    // Built fresh after applyDecorations() because ProseMirror replaces text
    // nodes when wrapping highlights in <mark> elements.
    const imageGroups = buildImageGroups(proseMirror);

    for (const highlight of allHighlights) {
      if (highlight.selectedText !== "[Image]") continue;
      // Find the closest offset group, then pick the stacked image within it
      let closestGroup: { offset: number; imgs: HTMLElement[] } | null = null;
      let closestDist = Infinity;
      for (const group of imageGroups) {
        const dist = Math.abs(group.offset - highlight.selectionStart);
        if (dist < closestDist) {
          closestDist = dist;
          closestGroup = group;
        }
      }
      if (closestGroup) {
        const stackIdx = imageStackIndex(
          highlight.selectionStart,
          highlight.selectionEnd
        );
        // Skip outlining/stickering if the photo at this stack index was
        // deleted — never move its comments or reactions onto another photo.
        const targetImg = closestGroup.imgs[stackIdx];
        if (targetImg) {
          outlineImage(targetImg, highlight);
          imageOf.set(highlight.id, targetImg);
        }
      }
    }

    // Reactions on an image: the sticker sits on the image's top-right
    // corner, like a sticker on a photo. It lives in an overlay beside the
    // editor (not inside ProseMirror's DOM), placed by placeImageStickers.
    if (reactionStickers) {
      for (const [id, img] of imageOf) {
        const items = reactionStickers[id];
        if (!items?.length) continue;
        const highlight = allHighlights.find((h) => h.id === id);
        const tint = hexToRgba(
          highlight?.color ?? AUTHOR_COLORS[0],
          highlight?.isActive ? 0.4 : 0.2
        );
        const chip = document.createElement("span");
        chip.className = "image-reaction-sticker";
        // The highlight tint over white, so it reads on any photo
        chip.style.background = `linear-gradient(${tint}, ${tint}), #FFFFFF`;
        chip.appendChild(buildSticker(id, items));
        overlay?.appendChild(chip);
        imageStickers.push({ chip, img });
        drawnStickerIds.push(id);
      }
    }
    imageStickersRef.current = imageStickers;
    placeImageStickers();
    reportStickers(drawnStickerIds);

    // Restore scroll position after the redraw
    window.scrollTo(0, scrollY);
  }, [
    editor,
    comments,
    isRiffMode,
    activeHighlightIds,
    pendingSelection,
    currentUserId,
    reactionStickers,
    animateStickersOnSelect,
    celebrate,
    reportStickers,
    placeImageStickers,
  ]);

  // Handle clicks on highlights and images
  const handleClick = useCallback(
    (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      // A caption counts as its image
      const img = target.tagName === "IMG" ? target : captionImage(target);

      // Bug fix: if the user has text selected they're drag-selecting —
      // let handleSelectionEnd take over instead of firing a highlight click.
      // The one selection that isn't a drag: once the reader has clicked into
      // the piece, ProseMirror selects a clicked image as a whole node.
      const sel = window.getSelection();
      const imageNodeSelected =
        !!img && editor?.state.selection instanceof NodeSelection;
      if (sel && !sel.isCollapsed && !imageNodeSelected) return;

      // Tapping a reaction sticker selects its passage, the same as tapping
      // the highlight (checked first, since overlapping marks can sit under it)
      const stickerFor = target
        .closest?.("[data-reaction-sticker-for]")
        ?.getAttribute("data-reaction-sticker-for");
      if (stickerFor) {
        e.stopPropagation();
        onHighlightClick([stickerFor]);
        return;
      }

      // Collect ALL marks at this click point (not just the innermost one).
      // elementsFromPoint returns elements top-to-bottom in z-order, so we get
      // every mark that overlaps at this pixel, covering nested/overlapping highlights.
      const marksAtPoint = document
        .elementsFromPoint(e.clientX, e.clientY)
        .filter((el): el is HTMLElement => el.matches("mark[data-comment-id]"));

      if (marksAtPoint.length > 0) {
        const commentIds = [
          ...new Set(
            marksAtPoint
              .map((m) => m.getAttribute("data-comment-id"))
              .filter((id): id is string => id !== null && id !== "__pending__")
          ),
        ];
        if (commentIds.length > 0) {
          e.stopPropagation();
          onHighlightClick(commentIds);
          return;
        }
      }

      // Click on non-highlighted content — clear active highlights
      if (isRiffMode && activeHighlightIds.length > 0) {
        onClearHighlight?.();
      }

      // Check for image click in riff mode
      if (isRiffMode && img) {
        e.stopPropagation();
        const commentIds = (img.getAttribute("data-comment-ids") ?? "")
          .split(" ")
          .filter((id) => id && id !== "__pending__");
        // First click: activate existing comments/reactions on this image.
        // Second click (once already active): open new compose.
        if (
          commentIds.length > 0 &&
          !commentIds.every((id) => activeHighlightIds.includes(id))
        ) {
          onHighlightClick(commentIds);
          return;
        }
        if (!onImageComment) return;
        const proseMirror = containerRef.current?.querySelector(".ProseMirror");
        const { start, end } = proseMirror
          ? getImageAnchor(proseMirror, img)
          : { start: 0, end: 0 };
        onImageComment(img.getBoundingClientRect(), start, end);
      }
    },
    [
      onHighlightClick,
      onClearHighlight,
      isRiffMode,
      onImageComment,
      activeHighlightIds,
      editor,
    ]
  );

  // Handle text selection (fires on both mouse and touch)
  const handleSelectionEnd = useCallback(() => {
    if (!isRiffMode || !containerRef.current) return;

    const proseMirror = containerRef.current.querySelector(".ProseMirror");
    if (!proseMirror) return;

    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || selection.rangeCount === 0)
      return;

    // A clicked image is selected as a whole node; with a caption its text
    // reads as selected, but it's an image click, which handleClick handles
    if (editor?.state.selection instanceof NodeSelection) return;

    const range = selection.getRangeAt(0);
    const text = selection.toString().trim();
    if (!text) return;

    // Check that at least part of the selection is within our editor
    if (
      !proseMirror.contains(range.startContainer) &&
      !proseMirror.contains(range.endContainer)
    )
      return;

    // Text selected inside one caption comments on the image, not the text.
    // Drop the selection; the click that follows this mouseup reaches
    // handleClick, which treats the caption as its image.
    const startImg = captionImage(range.startContainer);
    if (startImg && startImg === captionImage(range.endContainer)) {
      selection.removeAllRanges();
      return;
    }

    const start = getCharOffset(
      proseMirror as HTMLElement,
      range.startContainer,
      range.startOffset
    );
    const end = getCharOffset(
      proseMirror as HTMLElement,
      range.endContainer,
      range.endOffset
    );

    const rect = range.getBoundingClientRect();
    onSelection({ text, start, end, rect });
  }, [isRiffMode, onSelection, editor]);

  // Keep image reaction stickers on their image's corner as images load and
  // the layout changes size
  useEffect(() => {
    const container = containerRef.current;
    if (!editor || !container) return;
    const observer = new ResizeObserver(() => placeImageStickers());
    observer.observe(container);
    // An image's load event doesn't bubble, so listen while it travels down
    const onLoad = () => placeImageStickers();
    container.addEventListener("load", onLoad, true);
    window.addEventListener("resize", onLoad);
    return () => {
      observer.disconnect();
      container.removeEventListener("load", onLoad, true);
      window.removeEventListener("resize", onLoad);
    };
  }, [editor, placeImageStickers]);

  // Attach event listeners
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    el.addEventListener("click", handleClick);
    document.addEventListener("mouseup", handleSelectionEnd);
    document.addEventListener("touchend", handleSelectionEnd);

    return () => {
      el.removeEventListener("click", handleClick);
      document.removeEventListener("mouseup", handleSelectionEnd);
      document.removeEventListener("touchend", handleSelectionEnd);
    };
  }, [handleClick, handleSelectionEnd]);

  if (!editor) return null;

  return (
    <div
      ref={containerRef}
      className="write-editor"
      style={{ position: "relative" }}
    >
      <EditorContent editor={editor} style={{ cursor: "default" }} />
      <div
        ref={overlayRef}
        style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
      />
    </div>
  );
}
