import { Extension } from "@tiptap/react";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

// Marks a piece's opening paragraph (class "lead-paragraph") and the short
// labels a writer types above a section, "INTRO" or a bold "Prologue" (class
// "section-label"), so a page can style them: the magazine's drop cap goes
// on the first real paragraph, never on a title above it. Drawn as
// decorations because ProseMirror owns these elements and would undo a
// class added by hand.
//
// The rule for a label starts from the magazine book's (rule 16 in
// magazine/book/paginate.ts, which reads the page's HTML) and reaches a
// little further: a short line all in italics counts, and so does a short
// plain line that opens the piece ("Intro"), when a real paragraph follows.

// A label is at most this many words
const LABEL_MAX_WORDS = 4;
// Bold is strong evidence of a label. Anything weaker (capitals, italics, a
// plain opening line) must be followed by a paragraph of at least this many
// words ("LOL" is not a section)
const LABEL_LEADS_WORDS = 8;
// At most this many label lines open a piece
const OPENING_LABELS_MAX = 3;
const LETTER = /\p{L}/u;

const isHeading = (node: ProseMirrorNode) => node.type.name === "heading";
const isParagraph = (node: ProseMirrorNode) => node.type.name === "paragraph";
const words = (node: ProseMirrorNode) =>
  node.textContent.trim().split(/\s+/).filter(Boolean).length;
// The writer's blank line: a paragraph with nothing in it but, at most,
// spaces and line breaks
function isBlank(node: ProseMirrorNode): boolean {
  if (!isParagraph(node) || node.textContent.trim()) return false;
  let empty = true;
  node.forEach((child) => {
    if (!child.isText && child.type.name !== "hardBreak") empty = false;
  });
  return empty;
}

type LabelStyle = "bold" | "capitals" | "italic" | "plain";

function labelStyleOf(node: ProseMirrorNode): LabelStyle | null {
  if (!isParagraph(node)) return null;
  let onlyText = true;
  let bold = true;
  let italic = true;
  node.forEach((child) => {
    if (!child.isText) {
      // A line break, a photo or a mention: not a label
      onlyText = false;
      return;
    }
    if (!child.text?.trim()) return;
    if (!child.marks.some((mark) => mark.type.name === "bold")) bold = false;
    if (!child.marks.some((mark) => mark.type.name === "italic")) {
      italic = false;
    }
  });
  if (!onlyText) return null;
  const text = node.textContent.trim();
  if (!text || !LETTER.test(text)) return null;
  // A short sentence is a sentence, however it's styled
  if (/[.!?,;…]$/.test(text)) return null;
  if (words(node) > LABEL_MAX_WORDS) return null;
  if (bold) return "bold";
  if (text === text.toUpperCase() && text !== text.toLowerCase()) {
    return "capitals";
  }
  return italic ? "italic" : "plain";
}

function decorationsFor(doc: ProseMirrorNode): DecorationSet {
  const blocks: { node: ProseMirrorNode; from: number }[] = [];
  doc.forEach((node, offset) => blocks.push({ node, from: offset }));
  const rawStyles = blocks.map(({ node }) => labelStyleOf(node));
  // Past the opening, a plain short line is just a short line
  const styles = rawStyles.map((style) => (style === "plain" ? null : style));
  const labels = new Set<number>();

  // Where the piece opens, a writer may stack a title, a part and a section
  // ("The Ingredients of Satisfaction", then "Part 1: Scarcity"), styled or
  // plain, with headings among them. They are labels if a real paragraph
  // comes next.
  const openingLabels: number[] = [];
  let at = 0;
  for (; at < blocks.length; at += 1) {
    const { node } = blocks[at];
    if (isBlank(node) || isHeading(node)) continue;
    if (!rawStyles[at] || openingLabels.length === OPENING_LABELS_MAX) break;
    openingLabels.push(at);
  }
  const afterOpening = blocks[at]?.node;
  const last = openingLabels[openingLabels.length - 1];
  if (afterOpening && rawStyles[at]) {
    // More short lines than titles ever stack: a poem or a list, not labels
  } else if (
    afterOpening &&
    isParagraph(afterOpening) &&
    words(afterOpening) >= LABEL_LEADS_WORDS
  ) {
    // A real paragraph follows: every line above it is a title
    openingLabels.forEach((index) => labels.add(index));
  } else if (
    last !== undefined &&
    blocks.some(({ node }, index) => index > last && !isBlank(node))
  ) {
    // A styled line (bold, capitals, italics) says it is a title by itself,
    // whatever follows it ("INTRO", then "I was nine.", a photo or a
    // heading), and so does a plain line above one. A plain line with
    // nothing styled under it is just a short first line.
    const lastStyled = openingLabels.findLast(
      (index) => rawStyles[index] !== "plain"
    );
    openingLabels.forEach((index) => {
      if (lastStyled !== undefined && index <= lastStyled) labels.add(index);
    });
  }

  // Further in, a label has to introduce something: it is never the last
  // thing in a piece or followed by another label or a heading
  blocks.forEach((_, index) => {
    const style = styles[index];
    if (!style || labels.has(index)) return;
    const nextAt = blocks.findIndex(
      ({ node }, after) => after > index && !isBlank(node)
    );
    if (nextAt < 0) return;
    const next = blocks[nextAt].node;
    if (isHeading(next) || styles[nextAt]) return;
    if (
      style !== "bold" &&
      !(isParagraph(next) && words(next) >= LABEL_LEADS_WORDS)
    ) {
      return;
    }
    labels.add(index);
  });

  const decorations: Decoration[] = [];
  labels.forEach((index) => {
    const { node, from } = blocks[index];
    decorations.push(
      Decoration.node(from, from + node.nodeSize, { class: "section-label" })
    );
  });

  // The opening: the first thing that isn't a blank line, a heading or a
  // label. Only a paragraph of text is a lead (not a photo, a list, a quote).
  const openingAt = blocks.findIndex(
    ({ node }, index) =>
      !isBlank(node) && !isHeading(node) && !labels.has(index)
  );
  const opening = openingAt < 0 ? null : blocks[openingAt];
  if (opening && isParagraph(opening.node) && opening.node.firstChild?.isText) {
    decorations.push(
      Decoration.node(opening.from, opening.from + opening.node.nodeSize, {
        class: "lead-paragraph",
      })
    );
  }
  return DecorationSet.create(doc, decorations);
}

const leadParagraphKey = new PluginKey<DecorationSet>("leadParagraph");

export const LeadParagraph = Extension.create({
  name: "leadParagraph",
  addProseMirrorPlugins() {
    return [
      new Plugin<DecorationSet>({
        key: leadParagraphKey,
        state: {
          init: (_, state) => decorationsFor(state.doc),
          apply: (tr, old) => (tr.docChanged ? decorationsFor(tr.doc) : old),
        },
        props: {
          decorations: (state) => leadParagraphKey.getState(state),
        },
      }),
    ];
  },
});
