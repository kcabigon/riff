"use client";

import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import type { WritingSurfaceProps } from "@/components/read/PieceReader";
import {
  AUTHOR_COLORS,
  buildAuthorColorMap,
} from "@/components/read/ReadOnlyEditor";
import { imageStackIndex, type StickerItem } from "@/lib/reactions";

// Commenting on the book's pages. The read page draws highlights inside its
// editor; here a piece's text has been dealt out over several pages as plain
// copies of the editor's blocks, so the highlights are drawn onto those, and
// selections are read back from them.
//
// Every block carries the position of its first character in the piece
// (data-mb-at, set by the page-maker), counted the way the read page counts,
// so a comment made here lands on the same words there and the other way
// round.

interface BookCommentsProps extends WritingSurfaceProps {
  pieceId: string;
  // The book: holds every page
  root: RefObject<HTMLElement | null>;
  // Changes whenever the pages are laid out again (their blocks are new)
  layoutKey: unknown;
}

interface TextSpot {
  node: Text;
  start: number;
  end: number;
}

const PENDING_ID = "__pending__";

function hexToRgba(hex: string, alpha: number): string {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

const startOf = (block: HTMLElement) => Number(block.dataset.mbAt ?? 0);

// A captioned photo and its caption count as one thing to comment on
function captionImage(node: Node | null): HTMLImageElement | null {
  const el = node instanceof Element ? node : node?.parentElement;
  return (
    el?.closest("figcaption")?.closest("figure")?.querySelector("img") ?? null
  );
}

// The piece's photos, grouped by how much text comes before them. Photos
// with no text between them share a group and are told apart by their order
// in it, as on the read page.
function groupPhotos(
  blocks: HTMLElement[]
): { at: number; imgs: HTMLElement[] }[] {
  const groups: { at: number; imgs: HTMLElement[] }[] = [];
  for (const block of blocks) {
    const img = (
      block.tagName === "IMG" ? block : block.querySelector("img")
    ) as HTMLElement | null;
    if (!img) continue;
    const at = startOf(block);
    const last = groups.at(-1);
    if (last && last.at === at) last.imgs.push(img);
    else groups.push({ at, imgs: [img] });
  }
  return groups;
}

// One sticker: a passage's first two reaction emoji, then "+N". The same
// markup the read page builds (styled by reactions.css), without the motion.
function buildSticker(id: string, items: StickerItem[]): HTMLElement {
  const sticker = document.createElement("span");
  sticker.className = "reaction-sticker";
  sticker.setAttribute("data-reaction-sticker-for", id);
  sticker.setAttribute("aria-hidden", "true");
  for (const item of items.slice(0, 2)) {
    const glyph = document.createElement("span");
    glyph.className = "sticker-emoji";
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
  }
  if (items.length > 2) {
    const more = document.createElement("span");
    more.className = "sticker-more";
    more.setAttribute("data-glyph", `+${items.length - 2}`);
    sticker.appendChild(more);
  }
  return sticker;
}

export default function BookComments(props: BookCommentsProps) {
  const {
    pieceId,
    root,
    layoutKey,
    comments,
    isRiffMode,
    activeHighlightIds,
    pendingSelection,
    currentUserId,
    reactionStickers,
    onStickersDrawn,
  } = props;

  // The handlers read the latest props without being re-attached
  const latest = useRef(props);
  useEffect(() => {
    latest.current = props;
  });

  // ── Drawing ────────────────────────────────────────────────────────────
  useLayoutEffect(() => {
    const book = root.current;
    if (!book) return;
    const pageSelector = `.mb-page:not(.mb-page-copy)[data-piece-id="${pieceId}"]`;
    const blocks = [
      ...book.querySelectorAll<HTMLElement>(`${pageSelector} [data-mb-at]`),
    ].sort((a, b) => startOf(a) - startOf(b));

    // Start clean: take the last drawing off
    for (const block of blocks) {
      block.querySelectorAll("[data-mb-sticker]").forEach((el) => el.remove());
      block.querySelectorAll("mark[data-comment-id]").forEach((mark) => {
        const parent = mark.parentNode;
        mark.replaceWith(...mark.childNodes);
        parent?.normalize();
      });
      const images =
        block.tagName === "IMG" ? [block] : block.querySelectorAll("img");
      for (const img of images) {
        const el = img as HTMLElement;
        if (!el.hasAttribute("data-comment-ids")) continue;
        el.removeAttribute("data-comment-id");
        el.removeAttribute("data-comment-ids");
        el.removeAttribute("data-comment-active");
        el.style.outline = "";
        el.style.outlineOffset = "";
        el.style.cursor = "";
      }
    }
    if (!isRiffMode) {
      onStickersDrawn([]);
      return;
    }

    const authorColors = buildAuthorColorMap(comments);
    const highlights = comments
      .filter((c) => c.selectedText && c.selectionStart != null)
      .map((c) => ({
        id: c.id,
        text: c.selectedText,
        start: c.selectionStart as number,
        end: c.selectionEnd ?? null,
        strong: activeHighlightIds.includes(c.id),
        color: authorColors[c.authorId] || AUTHOR_COLORS[0],
      }));
    if (pendingSelection?.text && pendingSelection.start >= 0) {
      highlights.push({
        id: PENDING_ID,
        text: pendingSelection.text,
        start: pendingSelection.start,
        end: pendingSelection.end as number | null,
        strong: true,
        color:
          authorColors[currentUserId] ??
          AUTHOR_COLORS[
            Object.keys(authorColors).length % AUTHOR_COLORS.length
          ],
      });
    }

    // Where every stretch of text sits in the piece. Marks split text nodes,
    // so this is read again for each highlight.
    const textSpots = (): TextSpot[] => {
      const spots: TextSpot[] = [];
      for (const block of blocks) {
        let offset = startOf(block);
        const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
          const node = walker.currentNode as Text;
          spots.push({ node, start: offset, end: offset + node.length });
          offset += node.length;
        }
      }
      return spots;
    };
    const first = textSpots();
    let fullText = "";
    for (const spot of first) {
      if (spot.start > fullText.length) {
        fullText += " ".repeat(spot.start - fullText.length);
      }
      fullText += spot.node.data;
    }

    // A photo can carry several comments; the selected one decides its
    // outline
    const outline = (img: HTMLElement, h: (typeof highlights)[number]) => {
      const ids = (img.getAttribute("data-comment-ids") ?? "")
        .split(" ")
        .filter(Boolean);
      if (!ids.includes(h.id)) ids.push(h.id);
      img.setAttribute("data-comment-ids", ids.join(" "));
      if (h.strong || img.getAttribute("data-comment-active") !== "true") {
        img.setAttribute("data-comment-id", h.id);
        if (h.strong) img.setAttribute("data-comment-active", "true");
        img.style.outline = `3px solid ${h.strong ? h.color : hexToRgba(h.color, 0.5)}`;
        img.style.outlineOffset = "-3px";
        img.style.cursor = "pointer";
      }
    };
    const photoGroups = groupPhotos(blocks);

    const stickered: string[] = [];
    // Back to front, as the read page builds them
    for (const h of [...highlights].sort((a, b) => b.start - a.start)) {
      if (h.text === "[Image]") {
        // A comment on a photo: the photos nearest its saved position, then
        // the one it was made on among them. If that photo is gone, the
        // comment isn't moved onto another.
        const group = [...photoGroups].sort(
          (a, b) => Math.abs(a.at - h.start) - Math.abs(b.at - h.start)
        )[0];
        const photo = group?.imgs[imageStackIndex(h.start, h.end)];
        if (photo) outline(photo, h);
        continue;
      }

      // Find the words: at the saved position, then near it, then anywhere
      // if they appear only once
      let found = -1;
      if (fullText.substring(h.start, h.start + h.text.length) === h.text) {
        found = h.start;
      }
      if (found === -1) {
        const from = Math.max(0, h.start - 30);
        const near = fullText
          .substring(from, h.start + h.text.length + 30)
          .indexOf(h.text);
        if (near !== -1) found = from + near;
      }
      if (found === -1) {
        const once = fullText.indexOf(h.text);
        if (once !== -1 && fullText.indexOf(h.text, once + 1) === -1) {
          found = once;
        }
      }
      if (found === -1) continue;
      const end = found + h.text.length;

      const background = hexToRgba(h.color, h.strong ? 0.4 : 0.2);
      let lastMark: HTMLElement | null = null;
      let captionOf: HTMLImageElement | null = null;
      for (const spot of textSpots()) {
        if (spot.end <= found || spot.start >= end) continue;
        const from = Math.max(0, found - spot.start);
        const to = Math.min(spot.node.length, end - spot.start);
        if (from >= to) continue;
        const inCaption = captionImage(spot.node);
        if (inCaption) {
          captionOf = inCaption;
          continue;
        }
        const range = document.createRange();
        range.setStart(spot.node, from);
        range.setEnd(spot.node, to);
        const mark = document.createElement("mark");
        mark.setAttribute("data-comment-id", h.id);
        mark.style.cssText = `background: ${background}; color: inherit; cursor: pointer; padding: 0;`;
        range.surroundContents(mark);
        lastMark = mark;
      }
      if (!lastMark && captionOf) outline(captionOf, h);

      // The passage's reactions sit at its end, on the highlight color
      const items = reactionStickers[h.id];
      if (lastMark && items?.length) {
        const wrapper = document.createElement("span");
        wrapper.setAttribute("data-mb-sticker", "");
        wrapper.style.background = background;
        wrapper.appendChild(buildSticker(h.id, items));
        lastMark.after(wrapper);
        stickered.push(h.id);
      }
    }
    onStickersDrawn(stickered);
  }, [
    root,
    pieceId,
    layoutKey,
    comments,
    isRiffMode,
    activeHighlightIds,
    pendingSelection,
    currentUserId,
    reactionStickers,
    onStickersDrawn,
  ]);

  // ── Clicks and selections ──────────────────────────────────────────────
  useEffect(() => {
    const book = root.current;
    if (!book) return;
    const pageSelector = `.mb-page:not(.mb-page-copy)[data-piece-id="${pieceId}"]`;
    const blockOf = (node: Node | null): HTMLElement | null => {
      const el = node instanceof Element ? node : node?.parentElement;
      const block = el?.closest<HTMLElement>("[data-mb-at]") ?? null;
      return block?.closest(pageSelector) ? block : null;
    };
    // Position in the piece of a point in one of its blocks
    const positionOf = (block: HTMLElement, node: Node, offset: number) => {
      const before = document.createRange();
      before.selectNodeContents(block);
      before.setEnd(node, offset);
      return startOf(block) + before.toString().length;
    };

    const onClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (!target.closest?.(pageSelector)) return;
      const now = latest.current;
      const selection = window.getSelection();
      // A drag that selected text is handled on mouseup
      if (selection && !selection.isCollapsed) return;

      const stickerFor = target
        .closest("[data-reaction-sticker-for]")
        ?.getAttribute("data-reaction-sticker-for");
      if (stickerFor) {
        now.onHighlightClick([stickerFor]);
        return;
      }
      // Every highlight under the click, for passages that overlap
      const ids = [
        ...new Set(
          document
            .elementsFromPoint(event.clientX, event.clientY)
            .filter((el) => el.matches("mark[data-comment-id]"))
            .map((el) => el.getAttribute("data-comment-id"))
            .filter((id): id is string => !!id && id !== PENDING_ID)
        ),
      ];
      if (ids.length > 0) {
        now.onHighlightClick(ids);
        return;
      }
      if (!now.isRiffMode) return;
      if (now.activeHighlightIds.length > 0) now.onClearHighlight();

      // A photo: open its comment, or start one
      const img = target.tagName === "IMG" ? target : captionImage(target);
      const block = img ? blockOf(img) : null;
      if (!img || !block) return;
      // First click opens what's already on the photo; the next starts a
      // new comment
      const existing = (img.getAttribute("data-comment-ids") ?? "")
        .split(" ")
        .filter((id) => id && id !== PENDING_ID);
      if (
        existing.length > 0 &&
        !existing.every((id) => now.activeHighlightIds.includes(id))
      ) {
        now.onHighlightClick(existing);
        return;
      }
      const pieceBlocks = [
        ...book.querySelectorAll<HTMLElement>(`${pageSelector} [data-mb-at]`),
      ].sort((a, b) => startOf(a) - startOf(b));
      const group = groupPhotos(pieceBlocks).find((g) =>
        g.imgs.includes(img as HTMLElement)
      );
      const start = group?.at ?? startOf(block);
      const stacked = Math.max(0, group?.imgs.indexOf(img as HTMLElement) ?? 0);
      now.onImageComment?.(img.getBoundingClientRect(), start, start + stacked);
    };

    const onSelectionEnd = () => {
      const now = latest.current;
      if (!now.isRiffMode && !now.onReadQuoteSelection) return;
      const selection = window.getSelection();
      if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
        return;
      }
      const range = selection.getRangeAt(0);
      const startBlock = blockOf(range.startContainer);
      // The piece the selection starts in takes it
      if (!startBlock) return;
      const endBlock = blockOf(range.endContainer);

      // Text selected inside one caption comments on the photo: the click
      // that follows handles it
      const startImg = captionImage(range.startContainer);
      if (startImg && startImg === captionImage(range.endContainer)) {
        if (now.isRiffMode) selection.removeAllRanges();
        return;
      }

      let start = positionOf(
        startBlock,
        range.startContainer,
        range.startOffset
      );
      // A selection that runs on into another piece stops at this one's
      // block
      let end = endBlock
        ? positionOf(endBlock, range.endContainer, range.endOffset)
        : startOf(startBlock) + (startBlock.textContent?.length ?? 0);
      if (end < start) [start, end] = [end, start];

      // The words between those positions, read from the piece's text (the
      // browser's own copy puts line breaks where a paragraph crosses a
      // column)
      const blocks = [
        ...book.querySelectorAll<HTMLElement>(`${pageSelector} [data-mb-at]`),
      ].sort((a, b) => startOf(a) - startOf(b));
      let text = "";
      for (const block of blocks) {
        const at = startOf(block);
        const content = block.textContent ?? "";
        if (at + content.length <= start || at >= end) continue;
        text += content.substring(
          Math.max(0, start - at),
          Math.min(content.length, end - at)
        );
      }
      const lead = text.length - text.trimStart().length;
      text = text.trim();
      if (!text) return;
      start += lead;
      const rect = range.getBoundingClientRect();
      if (!now.isRiffMode) {
        now.onReadQuoteSelection?.({
          text,
          start,
          end: start + text.length,
          rect,
        });
        return;
      }
      now.onSelection({
        text,
        start,
        end: start + text.length,
        rect,
      });
    };

    book.addEventListener("click", onClick);
    document.addEventListener("mouseup", onSelectionEnd);
    document.addEventListener("touchend", onSelectionEnd);
    return () => {
      book.removeEventListener("click", onClick);
      document.removeEventListener("mouseup", onSelectionEnd);
      document.removeEventListener("touchend", onSelectionEnd);
    };
  }, [root, pieceId]);

  return null;
}
