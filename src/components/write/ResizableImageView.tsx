"use client";

import { NodeViewWrapper, NodeViewProps } from "@tiptap/react";
import { NodeSelection, TextSelection } from "@tiptap/pm/state";
import { useRef, useState, useCallback, useEffect } from "react";
import { IMAGE_CAPTION_MAX_LENGTH } from "@/components/editor/extensions/RiffImage";

export default function ResizableImageView({
  node,
  updateAttributes,
  selected,
  editor,
  getPos,
}: NodeViewProps) {
  const imgRef = useRef<HTMLImageElement>(null);
  const captionRef = useRef<HTMLTextAreaElement>(null);
  const [isResizing, setIsResizing] = useState(false);
  const align = (node.attrs.textAlign as string) || "center";

  // The caption box keeps its own copy while you type, so the cursor doesn't
  // jump when each keystroke round-trips through the editor.
  const savedCaption = (node.attrs.caption as string | null) ?? "";
  const [caption, setCaption] = useState(savedCaption);
  const [captionFocused, setCaptionFocused] = useState(false);
  useEffect(() => {
    if (!captionFocused) setCaption(savedCaption);
  }, [savedCaption, captionFocused]);

  // Only show the box when there's a caption, or the image itself is clicked to
  // add one. `selected` alone is also true while a drag selection or Cmd+A
  // covers the image, which would pop open empty boxes mid-select.
  const pos = getPos();
  const isNodeSelected =
    selected &&
    editor.state.selection instanceof NodeSelection &&
    editor.state.selection.from === pos;
  const showCaption =
    editor.isEditable &&
    (caption.length > 0 || isNodeSelected || captionFocused);

  // Grow the box to fit the caption instead of scrolling inside it. Its width
  // isn't known until the image loads, and changes when the image is resized
  // or the screen turns, so re-measure whenever the box's width changes.
  const fitCaption = useCallback(() => {
    const el = captionRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, []);

  useEffect(() => {
    fitCaption();
  }, [caption, showCaption, fitCaption]);

  useEffect(() => {
    const el = captionRef.current;
    if (!el || !showCaption) return;
    let lastWidth = el.offsetWidth;
    const observer = new ResizeObserver(() => {
      if (el.offsetWidth === lastWidth) return;
      lastWidth = el.offsetWidth;
      fitCaption();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [showCaption, fitCaption]);

  const handleCaptionChange = (value: string) => {
    // Plain text, one paragraph
    const clean = value.replace(/\n/g, " ").slice(0, IMAGE_CAPTION_MAX_LENGTH);
    setCaption(clean);
    updateAttributes({ caption: clean.trim() ? clean : null });
  };

  // Enter or Escape finishes the caption: put the cursor in the text after the
  // image, adding an empty paragraph if nothing typeable follows it.
  const leaveCaption = () => {
    captionRef.current?.blur();
    const imagePos = getPos();
    if (typeof imagePos !== "number") return;
    const after = imagePos + node.nodeSize;
    editor
      .chain()
      .focus()
      .command(({ tr, state }) => {
        // Text right after the image (a paragraph, heading…): start of it.
        // Anything else (another image, a list, the end of the piece or quote):
        // a new empty paragraph, so the next keystroke can't replace a node.
        if (tr.doc.resolve(after).nodeAfter?.isTextblock) {
          tr.setSelection(TextSelection.create(tr.doc, after + 1));
        } else {
          tr.insert(after, state.schema.nodes.paragraph.create());
          tr.setSelection(TextSelection.create(tr.doc, after + 1));
        }
        return true;
      })
      .run();
  };

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setIsResizing(true);

      const startX = e.clientX;
      const startWidth = imgRef.current?.offsetWidth ?? 300;

      const handleMouseMove = (moveEvent: MouseEvent) => {
        const diff = moveEvent.clientX - startX;
        const newWidth = Math.max(100, startWidth + diff);
        updateAttributes({ width: `${newWidth}px` });
      };

      const handleMouseUp = () => {
        setIsResizing(false);
        document.removeEventListener("mousemove", handleMouseMove);
        document.removeEventListener("mouseup", handleMouseUp);
      };

      document.addEventListener("mousemove", handleMouseMove);
      document.addEventListener("mouseup", handleMouseUp);
    },
    [updateAttributes]
  );

  // Touch resize for mobile
  const handleTouchStart = useCallback(
    (e: React.TouchEvent) => {
      e.stopPropagation();
      setIsResizing(true);

      const startX = e.touches[0].clientX;
      const startWidth = imgRef.current?.offsetWidth ?? 300;

      const handleTouchMove = (moveEvent: TouchEvent) => {
        const diff = moveEvent.touches[0].clientX - startX;
        const newWidth = Math.max(100, startWidth + diff);
        updateAttributes({ width: `${newWidth}px` });
      };

      const handleTouchEnd = () => {
        setIsResizing(false);
        document.removeEventListener("touchmove", handleTouchMove);
        document.removeEventListener("touchend", handleTouchEnd);
      };

      document.addEventListener("touchmove", handleTouchMove);
      document.addEventListener("touchend", handleTouchEnd);
    },
    [updateAttributes]
  );

  return (
    <NodeViewWrapper
      className="resizable-image"
      style={{
        display: "flex",
        justifyContent:
          align === "center"
            ? "center"
            : align === "right"
              ? "flex-end"
              : "flex-start",
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          width: "fit-content",
          maxWidth: "100%",
        }}
      >
        <div
          style={{
            display: "inline-block",
            position: "relative",
            maxWidth: "100%",
          }}
        >
          <img
            ref={imgRef}
            src={node.attrs.src}
            alt={node.attrs.alt || ""}
            title={node.attrs.title || undefined}
            style={{
              display: "block",
              maxWidth: "100%",
              height: "auto",
              width: node.attrs.width || undefined,
              outline: selected ? "2px solid #00FF66" : "none",
              cursor: "pointer",
            }}
            draggable={false}
          />

          {/* Resize handle — bottom right corner */}
          {selected && (
            <div
              onMouseDown={handleMouseDown}
              onTouchStart={handleTouchStart}
              style={{
                position: "absolute",
                bottom: "-8px",
                right: "-8px",
                width: "20px",
                height: "20px",
                cursor: "nwse-resize",
                zIndex: 10,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/icons/resize.svg"
                alt="Resize"
                width={16}
                height={16}
                draggable={false}
              />
            </div>
          )}
        </div>

        {showCaption && (
          <textarea
            ref={captionRef}
            className="image-caption-input"
            rows={1}
            value={caption}
            placeholder="Add a caption…"
            maxLength={IMAGE_CAPTION_MAX_LENGTH}
            aria-label="Image caption"
            onChange={(e) => handleCaptionChange(e.target.value)}
            onFocus={() => setCaptionFocused(true)}
            onBlur={() => {
              setCaptionFocused(false);
              const trimmed = caption.trim();
              if (trimmed !== caption) {
                setCaption(trimmed);
                updateAttributes({ caption: trimmed || null });
              }
            }}
            onKeyDown={(e) => {
              // Enter that confirms a Japanese/Chinese input candidate isn't "done"
              if (e.nativeEvent.isComposing) return;
              if (e.key === "Enter" || e.key === "Escape") {
                e.preventDefault();
                leaveCaption();
              }
            }}
            style={{ textAlign: align as "left" | "center" | "right" }}
          />
        )}
      </div>
    </NodeViewWrapper>
  );
}
