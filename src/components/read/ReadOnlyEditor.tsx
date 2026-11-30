"use client";

import { useRef, useEffect, useCallback } from "react";
import { useEditor, EditorContent, Extension } from "@tiptap/react";
import { NodeSelection, Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { getSharedExtensions } from "@/components/editor/extensions/sharedExtensions";
import "@/app/write/[pieceId]/editor.css";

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
  comments: CommentData[];
  isRiffMode: boolean;
  activeHighlightIds: string[];
  pendingSelection: PendingSelection | null;
  currentUserId?: string;
  onSelection: (selection: PendingSelection) => void;
  onHighlightClick: (commentIds: string[]) => void;
  onClearHighlight?: () => void;
  onImageComment?: (rect: DOMRect, charOffset: number) => void;
  onEditorReady?: () => void;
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

// Text offset of an image: the length of all text before it. Image comments
// store this as their selectionStart.
function getImageCharOffset(root: Element, img: Element): number {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let offset = 0;
  while (walker.nextNode()) {
    if (
      img.compareDocumentPosition(walker.currentNode) &
      Node.DOCUMENT_POSITION_FOLLOWING
    ) {
      break;
    }
    offset += (walker.currentNode.textContent || "").length;
  }
  return offset;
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
}: ReadOnlyEditorProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [...getSharedExtensions(), CommentHighlights],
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

    // Reset image comment styles
    proseMirror.querySelectorAll("img[data-comment-id]").forEach((img) => {
      const el = img as HTMLElement;
      el.removeAttribute("data-comment-id");
      el.style.outline = "";
      el.style.outlineOffset = "";
      el.style.cursor = "";
    });

    if (!isRiffMode) {
      applyDecorations();
      return;
    }

    // Build author → color map
    const authorColors = buildAuthorColorMap(comments);

    // Build all items to highlight: existing comments + pending selection
    const allHighlights: {
      id: string;
      selectedText: string;
      selectionStart: number;
      isActive: boolean;
      isPending: boolean;
      color: string;
    }[] = comments
      .filter((c) => c.selectedText && c.selectionStart != null)
      .map((c) => ({
        id: c.id,
        selectedText: c.selectedText,
        selectionStart: c.selectionStart!,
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
        isActive: false,
        isPending: true,
        color: pendingColor,
      });
    }

    if (allHighlights.length === 0) {
      applyDecorations();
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
      img.setAttribute("data-comment-id", highlight.id);
      img.style.outline = `3px solid ${highlight.isActive || highlight.isPending ? highlight.color : hexToRgba(highlight.color, 0.5)}`;
      img.style.outlineOffset = "2px";
      img.style.cursor = "pointer";
    };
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

    applyDecorations();

    for (const { img, highlight } of captionComments) {
      outlineImage(img, highlight);
    }

    // Highlight images that have comments
    const images = proseMirror.querySelectorAll("img");
    const imageTextOffsets: { img: HTMLElement; offset: number }[] = [];
    if (images.length > 0) {
      const textNodes = buildTextNodeMap(proseMirror);
      for (const img of images) {
        // Find the text offset just before this image
        let offset = 0;
        for (const tn of textNodes) {
          if (
            img.compareDocumentPosition(tn.node) &
            Node.DOCUMENT_POSITION_FOLLOWING
          ) {
            break;
          }
          offset = tn.end;
        }
        imageTextOffsets.push({ img: img as HTMLElement, offset });
      }
    }

    for (const highlight of allHighlights) {
      if (highlight.selectedText !== "[Image]") continue;
      // Find the closest image to this offset
      let closestImg: HTMLElement | null = null;
      let closestDist = Infinity;
      for (const { img, offset } of imageTextOffsets) {
        const dist = Math.abs(offset - highlight.selectionStart);
        if (dist < closestDist) {
          closestDist = dist;
          closestImg = img;
        }
      }
      if (closestImg) outlineImage(closestImg, highlight);
    }

    // Restore scroll position after the redraw
    window.scrollTo(0, scrollY);
  }, [
    editor,
    comments,
    isRiffMode,
    activeHighlightIds,
    pendingSelection,
    currentUserId,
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
        const existingCommentId = img.getAttribute("data-comment-id");
        // First click: activate existing comment. Second click: open new compose.
        // "__pending__" is the reader's own unsent comment, not one to activate.
        if (
          existingCommentId &&
          existingCommentId !== "__pending__" &&
          !activeHighlightIds.includes(existingCommentId)
        ) {
          onHighlightClick([existingCommentId]);
          return;
        }
        if (!onImageComment) return;
        const proseMirror = containerRef.current?.querySelector(".ProseMirror");
        onImageComment(
          img.getBoundingClientRect(),
          proseMirror ? getImageCharOffset(proseMirror, img) : 0
        );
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
    <div ref={containerRef} className="write-editor">
      <EditorContent editor={editor} style={{ cursor: "default" }} />
    </div>
  );
}
