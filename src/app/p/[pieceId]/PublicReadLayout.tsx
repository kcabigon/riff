"use client";

import { useEffect, useRef } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import { getSharedExtensions } from "@/components/editor/extensions/sharedExtensions";
import "@/app/write/[pieceId]/editor.css";
import Image from "next/image";
import Link from "next/link";
import { isReviewTitle } from "@/components/annual-review/tracking";
import { formatSubmittedDate } from "@/lib/timeAgo";

interface HighlightedQuote {
  text: string;
  start: number;
  end: number;
  accent: string;
}

interface PublicReadLayoutProps {
  piece: {
    id: string;
    title: string;
    subtitle: string | null;
    currentContent: string;
    wordCount: number;
    readLengthMin: number;
    submittedAt: string | null;
    author: {
      id: string;
      name: string | null;
      username: string | null;
      avatarUrl: string | null;
    };
  };
  highlightedQuote?: HighlightedQuote | null;
}

function hexToRgba(hex: string, alpha: number): string {
  const cleaned = hex.replace(/^#/, "");
  if (cleaned.length !== 6) return `rgba(0, 255, 102, ${alpha})`;
  const r = parseInt(cleaned.slice(0, 2), 16);
  const g = parseInt(cleaned.slice(2, 4), 16);
  const b = parseInt(cleaned.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function ReadOnlyContent({
  content,
  highlightedQuote,
}: {
  content: string;
  highlightedQuote?: HighlightedQuote | null;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const editor = useEditor({
    immediatelyRender: false,
    extensions: getSharedExtensions(),
    content,
    editable: false,
  });

  // Highlight and scroll directly to a shared quote when opened via a quote link
  useEffect(() => {
    if (!editor || !highlightedQuote || !containerRef.current) return;
    const prose = containerRef.current.querySelector(".ProseMirror");
    if (!prose) return;

    prose.querySelectorAll("mark[data-quote-link]").forEach((mark) => {
      const parent = mark.parentNode;
      mark.replaceWith(...mark.childNodes);
      parent?.normalize();
    });

    const spots: { node: Text; start: number; end: number }[] = [];
    const walker = document.createTreeWalker(prose, NodeFilter.SHOW_TEXT);
    let offset = 0;
    while (walker.nextNode()) {
      const node = walker.currentNode as Text;
      spots.push({ node, start: offset, end: offset + node.length });
      offset += node.length;
    }

    const fullText = spots.map((s) => s.node.data).join("");
    let from = highlightedQuote.start;
    let to = highlightedQuote.end;

    // Fallback to text match if HTML/DOM whitespace shifts slightly
    const needle = highlightedQuote.text.replace(/\s+/g, " ");
    if (fullText.slice(from, to).trim().replace(/\s+/g, " ") !== needle) {
      const idx = fullText.indexOf(needle);
      if (idx >= 0) {
        from = idx;
        to = idx + needle.length;
      } else {
        const firstLine = highlightedQuote.text.split("\n")[0]?.trim() ?? "";
        const lineIdx = firstLine ? fullText.indexOf(firstLine) : -1;
        if (lineIdx >= 0) {
          from = lineIdx;
          to = Math.min(
            fullText.length,
            lineIdx + highlightedQuote.end - highlightedQuote.start
          );
        }
      }
    }

    const bg = hexToRgba(highlightedQuote.accent, 0.32);
    let firstMark: HTMLElement | null = null;

    // Wrap matching text segments back-to-front so node offsets remain stable
    for (let i = spots.length - 1; i >= 0; i--) {
      const spot = spots[i];
      if (spot.end <= from || spot.start >= to) continue;
      const segStart = Math.max(0, from - spot.start);
      const segEnd = Math.min(spot.node.length, to - spot.start);
      if (segStart >= segEnd) continue;
      const range = document.createRange();
      range.setStart(spot.node, segStart);
      range.setEnd(spot.node, segEnd);
      const mark = document.createElement("mark");
      mark.setAttribute("data-quote-link", "true");
      mark.style.cssText = `background: ${bg}; color: inherit; padding: 1px 0;`;
      range.surroundContents(mark);
      firstMark = mark;
    }

    if (firstMark) {
      const target = firstMark;
      window.setTimeout(() => {
        target.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 120);
    }
  }, [editor, highlightedQuote]);

  if (!editor) return null;

  return (
    <div ref={containerRef} className="write-editor">
      <EditorContent editor={editor} style={{ cursor: "default" }} />
    </div>
  );
}

export default function PublicReadLayout({
  piece,
  highlightedQuote,
}: PublicReadLayoutProps) {
  const authorName = piece.author.name || piece.author.username || "Anonymous";

  return (
    <div style={{ minHeight: "100vh", backgroundColor: "#FFFFFF" }}>
      {/* Minimal header */}
      <div
        style={{
          borderBottom: "1px solid #E6E6E6",
          padding: "16px 24px",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Link href="/" style={{ display: "flex" }}>
          <Image
            src="/images/riff_logo_black_shadow.svg"
            alt="Riff"
            width={44}
            height={28}
          />
        </Link>
      </div>

      {/* Content */}
      <div
        style={{
          maxWidth: "680px",
          margin: "0 auto",
          padding: "48px 24px 96px",
        }}
      >
        {/* Title */}
        <h1
          style={{
            fontFamily: "var(--font-dm-serif-text)",
            fontSize: "clamp(32px, 5vw, 40px)",
            fontWeight: 400,
            color: "#000000",
            margin: "0 0 12px 0",
            lineHeight: 1.2,
          }}
        >
          {piece.title || "Untitled"}
        </h1>

        {/* Subtitle */}
        {piece.subtitle && (
          <p
            style={{
              fontFamily: "var(--font-dm-sans)",
              fontSize: "16px",
              fontWeight: 300,
              color: "#808080",
              margin: "0 0 24px 0",
              lineHeight: 1.5,
            }}
          >
            {piece.subtitle}
          </p>
        )}

        {/* Author + metadata */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "12px",
            marginBottom: "40px",
            paddingBottom: "24px",
            borderBottom: "1px solid #E6E6E6",
          }}
        >
          {piece.author.avatarUrl ? (
            <Image
              src={piece.author.avatarUrl}
              alt={authorName}
              width={32}
              height={32}
              style={{ borderRadius: "64px", border: "2px solid #000000" }}
            />
          ) : (
            <div
              style={{
                width: "32px",
                height: "32px",
                borderRadius: "64px",
                border: "2px solid #000000",
                backgroundColor: "#E6E6E6",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontFamily: "var(--font-dm-serif-text)",
                fontSize: "12px",
                fontWeight: 400,
                color: "#000000",
                flexShrink: 0,
              }}
            >
              {authorName[0]?.toUpperCase() ?? "?"}
            </div>
          )}
          <div>
            <p
              style={{
                fontFamily: "var(--font-dm-sans)",
                fontSize: "16px",
                fontWeight: 300,
                color: "#000000",
                margin: "0 0 2px 0",
              }}
            >
              {authorName}
            </p>
            <p
              style={{
                fontFamily: "var(--font-dm-sans)",
                fontSize: "12px",
                fontWeight: 300,
                color: "#808080",
                margin: 0,
              }}
            >
              {piece.readLengthMin} min read
              {piece.wordCount > 0 &&
                ` · ${piece.wordCount.toLocaleString()} words`}
              {piece.submittedAt &&
                ` · ${formatSubmittedDate(piece.submittedAt)}`}
            </p>
          </div>
        </div>

        {/* Body */}
        <ReadOnlyContent
          content={piece.currentContent}
          highlightedQuote={highlightedQuote}
        />

        {/* A shared annual review invites its reader to write their own */}
        {isReviewTitle(piece.title) && (
          <div
            style={{
              marginTop: "64px",
              padding: "32px",
              border: "2px solid #000000",
              boxShadow: "8px 8px 0 0 #00FF66",
              background: "#FFFFFF",
            }}
          >
            <p
              style={{
                fontFamily: "var(--font-dm-serif-text)",
                fontSize: "28px",
                lineHeight: 1.1,
                color: "#000000",
                margin: "0 0 12px 0",
              }}
            >
              Write your own annual review.
            </p>
            <p
              style={{
                fontFamily: "var(--font-dm-sans)",
                fontSize: "16px",
                fontWeight: 300,
                color: "#000000",
                margin: "0 0 24px 0",
                lineHeight: 1.5,
              }}
            >
              A few quick questions to bring the year back, then eight short
              chapters you write yourself. You leave with an essay about your
              year and a card to share. No account needed to start.
            </p>
            <Link
              href="/annual-review?from=share"
              style={{
                display: "inline-block",
                padding: "16px 28px",
                border: "2px solid #000000",
                background: "#000000",
                color: "#FFFFFF",
                fontFamily: "var(--font-dm-sans)",
                fontSize: "16px",
                fontWeight: 700,
                textDecoration: "none",
              }}
            >
              Start my review
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
