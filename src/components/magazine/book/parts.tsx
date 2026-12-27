"use client";

// The building blocks a magazine page is made of, shared by the book on
// screen (MagazineBook) and the printed zine (components/zine).

import { useEffect, useLayoutEffect, useRef, type CSSProperties } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import { getSharedExtensions } from "@/components/editor/extensions/sharedExtensions";
// integration: antenna
import { ANTENNA_NODE } from "@/integrations/antenna";
import Avatar from "@/components/shared/Avatar";
import type { MagazinePiece } from "../MagazineIssue";

/** What a page needs to know about a piece (it has no use for comments) */
export type PrintedPiece = Omit<MagazinePiece, "comments" | "isPublic">;

// One accent per piece, in order (the same rotation as the scrolling view)
export const ACCENTS = ["#00FF66", "#01EFFC", "#EECF01", "#FF6B35"];

export const twoDigits = (n: number) => String(n).padStart(2, "0");

// A pull quote longer than this is too long to set large on a page
const QUOTE_MAX_LENGTH = 180;

/** The shortest pull quote the writer marked in a piece, if any. */
export function pullQuoteOf(content: string): string | null {
  const parsed = new DOMParser().parseFromString(content, "text/html");
  const quotes = [...parsed.querySelectorAll("blockquote")]
    .map((quote) => quote.textContent?.replace(/\s+/g, " ").trim() ?? "")
    .filter((text) => text.length > 0 && text.length <= QUOTE_MAX_LENGTH)
    .sort((a, b) => a.length - b.length);
  return quotes[0] ?? null;
}

/** The read-only editor, unseen: the source of a piece's rendered blocks. */
export function PieceSource({
  piece,
  onReady,
}: {
  piece: PrintedPiece;
  onReady: (pieceId: string, content: HTMLElement) => void;
}) {
  const editor = useEditor({
    immediatelyRender: false,
    // integration: antenna (a different way to present the pieces)
    extensions: getSharedExtensions({ exclude: [ANTENNA_NODE] }),
    content: piece.content,
    editable: false,
  });
  useEffect(() => {
    if (!editor) return;
    // The view's element exists once EditorContent has mounted it
    const frame = requestAnimationFrame(() =>
      onReady(piece.id, editor.view.dom as HTMLElement)
    );
    return () => cancelAnimationFrame(frame);
  }, [editor, piece.id, onReady]);
  return editor ? <EditorContent editor={editor} /> : null;
}

/** A column of a text page, filled with the blocks the page-maker gave it. */
export function Blocks({
  nodes,
  className,
  style,
}: {
  nodes: HTMLElement[];
  className: string;
  style?: CSSProperties;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Left alone when nothing changed, so a reader's text selection survives
    const same =
      el.childNodes.length === nodes.length &&
      nodes.every((node, index) => el.childNodes[index] === node);
    if (!same) el.replaceChildren(...nodes);
  });
  return <div ref={ref} className={className} style={style} />;
}

export function Byline({
  piece,
  readTime = true,
}: {
  piece: PrintedPiece;
  readTime?: boolean;
}) {
  return (
    <div className="mb-byline">
      <Avatar
        user={{
          id: piece.author.id,
          name: piece.author.name,
          username: null,
          avatarUrl: piece.author.avatarUrl,
        }}
        size={32}
      />
      <p>
        By <strong>{piece.author.name}</strong>
        {readTime && (
          <>
            <span className="mb-dot">·</span>
            {piece.readLengthMin} min read
          </>
        )}
      </p>
    </div>
  );
}

/** A word longer than this may break across two lines, so it is never the one */
const HIT_MAX_LETTERS = 12;

/** A letter or number with the marks on it (an accent, a vowel sign) */
const LETTER = /[\p{L}\p{N}]\p{M}*/gu;
/** A word between what is not part of it; marks can end a word, never start one */
const WORD_EDGES = /^([^\p{L}\p{N}]*)(.*?)([^\p{L}\p{N}\p{M}]*)$/u;

/**
 * A piece's title with one word on the brush-stroke highlight in the piece's
 * color: the longest word (the last of them, on a tie), which is usually the
 * one that carries the title. Punctuation around the word stays outside the
 * stroke; accents and vowel signs stay with their letters. A one-word or very
 * short title, or one whose longest word is too long to highlight, is left
 * plain.
 */
export function Title({ text }: { text: string }) {
  const words = text.split(/(\s+)/);
  const lengths = words.map(
    (w) => [...(w.match(LETTER) ?? []).join("")].length
  );
  const longest = Math.max(...lengths);
  const hit = lengths.lastIndexOf(longest);
  if (
    words.filter((w) => w.trim()).length < 2 ||
    longest < 4 ||
    longest > HIT_MAX_LETTERS
  ) {
    return text;
  }
  const [, before, word, after] = words[hit].match(WORD_EDGES) ?? [];
  return (
    <>
      {words.slice(0, hit).join("")}
      {before}
      <span className="mb-hit">{word}</span>
      {after}
      {words.slice(hit + 1).join("")}
    </>
  );
}

/** The headline block above a piece's first columns (pieces with a photo). */
export function Headline({
  piece,
  index,
  readTime = true,
}: {
  piece: PrintedPiece;
  index: number;
  readTime?: boolean;
}) {
  return (
    <header className="mb-headline">
      <p className="mb-kicker">No. {twoDigits(index + 1)}</p>
      <h2>
        <Title text={piece.title || "Untitled"} />
      </h2>
      {piece.subtitle && <p className="mb-deck">{piece.subtitle}</p>}
      <Byline piece={piece} readTime={readTime} />
    </header>
  );
}
