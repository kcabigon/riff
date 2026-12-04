// What kind of piece is this, and how should the magazine set it?
//
// THE SYSTEM
//
// 1. Every piece is one KIND. The kind is worked out from the shape of what
//    the writer typed (line lengths, line breaks, embeds), never from what
//    the words mean.
// 2. Every kind has one FORMAT: how many columns, whether it opens with a
//    drop cap, how paragraphs are marked. The page-maker (paginate.ts) only
//    ever sees the format.
// 3. The guess comes with how SURE it is and WHY, in words a person can
//    read. Nothing acts on that yet: it is written on each page
//    (data-piece-kind, data-piece-kind-why) so a real issue can be checked
//    for wrong guesses before anything is built to correct them.
//
// To add a kind: add it to KINDS with its format, and teach classify() to
// spot it. Nothing in the page-maker needs to know its name.

export type PieceKind = "prose" | "verse" | "short-lines" | "media";

export interface PieceFormat {
  // Columns to a page: two, or one wide one in larger type
  columns: 1 | 2;
  // The first paragraph opens with a large first letter
  dropCap: boolean;
  // Which paragraphs get a first-line indent: every one that follows
  // another, only the long ones (short lines sit flush), or none
  indent: "all" | "long" | "none";
  // Paragraphs are stanzas: a line of space between them
  stanzas: boolean;
}

export const KINDS: Record<
  PieceKind,
  { label: string; describe: string; format: PieceFormat }
> = {
  prose: {
    label: "Essay or story",
    describe: "Two columns, drop cap, indented paragraphs",
    format: { columns: 2, dropCap: true, indent: "all", stanzas: false },
  },
  verse: {
    label: "Poem",
    describe: "One column, lines as written, space between stanzas",
    format: { columns: 1, dropCap: false, indent: "none", stanzas: true },
  },
  "short-lines": {
    label: "List or short takes",
    describe: "One wide column, short lines flush left",
    format: { columns: 1, dropCap: false, indent: "long", stanzas: false },
  },
  media: {
    label: "Video or music piece",
    describe: "One wide column, videos at full width",
    format: { columns: 1, dropCap: true, indent: "all", stanzas: false },
  },
};

export interface Classification {
  kind: PieceKind;
  // False when the piece sits near a boundary between kinds
  sure: boolean;
  // What it was judged on, in plain words
  why: string;
}

// ── What is measured ─────────────────────────────────────────────────────

// A paragraph this short reads as a line, not as prose
export const SHORT_PARAGRAPH_WORDS = 20;
// A poem: at least this many lines, typically this short
const MIN_LINES_OF_VERSE = 4;
const VERSE_LINE_WORDS = 10;
// Fewest paragraphs before "mostly short lines" means anything
const MIN_PARAGRAPHS_TO_JUDGE = 8;
// Two or more embeds make a piece about its videos or music
const MEDIA_EMBEDS = 2;

// How far past a boundary a piece must be for the guess to be sure
const VERSE_SURE_WORDS = 8;
const VERSE_NEAR_WORDS = 14;
const SHORT_SURE_WORDS = 12;
const SHORT_NEAR_WORDS = 26;

export const wordsIn = (el: Element) =>
  (el.textContent ?? "").trim().split(/\s+/).filter(Boolean).length;

// A paragraph that opens with a quotation mark: a line of dialogue, which is
// prose however short it is
const OPENS_WITH_QUOTE = /^\s*["“‘'«]/;

export const isList = (block: HTMLElement) =>
  block.tagName === "UL" || block.tagName === "OL";

// A video or music embed standing on its own (not one inside a list item or
// quote, which stays with its text)
export const isEmbed = (block: HTMLElement) =>
  block.tagName === "DIV" && !!block.querySelector(":scope > iframe");

const median = (sorted: number[]) => sorted[Math.floor(sorted.length / 2)] ?? 0;

/** Works out a piece's kind from the blocks the editor rendered. */
export function classify(source: HTMLElement): Classification {
  const blocks = [...source.children] as HTMLElement[];
  const embeds = blocks.filter(isEmbed).length;

  // Paragraphs, wherever they sit, dialogue aside
  const paragraphs = blocks
    .flatMap((block) =>
      block.tagName === "P"
        ? [block]
        : block.tagName === "BLOCKQUOTE" || isList(block)
          ? [...block.querySelectorAll<HTMLElement>("p")]
          : []
    )
    .filter((p) => !OPENS_WITH_QUOTE.test(p.textContent ?? ""));
  const paragraphWords = paragraphs
    .map(wordsIn)
    .filter((count) => count > 0)
    .sort((a, b) => a - b);

  // Lines: a paragraph is one line unless the writer broke it with
  // shift-return, in which case each of those is a line
  const verseParagraphs = blocks.flatMap((block) =>
    block.tagName === "P"
      ? [block]
      : block.tagName === "BLOCKQUOTE"
        ? [...block.querySelectorAll<HTMLElement>("p")]
        : []
  );
  const lineWords = verseParagraphs
    .flatMap((p) => p.innerHTML.split(/<br[^>]*>/i))
    .map((html) => html.replace(/<[^>]+>/g, " ").trim())
    .filter((text) => text && !OPENS_WITH_QUOTE.test(text))
    .map((text) => text.split(/\s+/).length)
    .sort((a, b) => a - b);
  // Lines the writer broke by hand, the surest sign of verse
  const brokenLines = verseParagraphs.reduce(
    (count, p) => count + p.querySelectorAll("br:not(:last-child)").length,
    0
  );

  const typicalLine = median(lineWords);
  const typicalParagraph = median(paragraphWords);
  const lineFacts = `${lineWords.length} lines, typically ${typicalLine} ${typicalLine === 1 ? "word" : "words"}`;
  const paragraphFacts = `${paragraphWords.length} paragraphs, typically ${typicalParagraph} words`;

  if (embeds >= MEDIA_EMBEDS) {
    return {
      kind: "media",
      sure: true,
      why: `${embeds} videos or music embeds`,
    };
  }
  if (
    lineWords.length >= MIN_LINES_OF_VERSE &&
    typicalLine <= VERSE_LINE_WORDS
  ) {
    return {
      kind: "verse",
      // Hand-broken lines, or very short ones, leave little doubt
      sure:
        brokenLines >= MIN_LINES_OF_VERSE || typicalLine <= VERSE_SURE_WORDS,
      why: lineFacts,
    };
  }
  if (
    paragraphWords.length >= MIN_PARAGRAPHS_TO_JUDGE &&
    typicalParagraph < SHORT_PARAGRAPH_WORDS
  ) {
    return {
      kind: "short-lines",
      sure: typicalParagraph <= SHORT_SURE_WORDS,
      why: paragraphFacts,
    };
  }

  // Prose, unless it sits close to one of the lines above
  if (
    lineWords.length >= MIN_LINES_OF_VERSE &&
    typicalLine <= VERSE_NEAR_WORDS
  ) {
    return { kind: "prose", sure: false, why: `${lineFacts}: could be a poem` };
  }
  if (brokenLines >= MIN_LINES_OF_VERSE) {
    return {
      kind: "prose",
      sure: false,
      why: `${brokenLines} lines broken by hand: part of it may be a poem`,
    };
  }
  if (
    paragraphWords.length >= MIN_LINES_OF_VERSE &&
    typicalParagraph < SHORT_NEAR_WORDS
  ) {
    return {
      kind: "prose",
      sure: false,
      why: `${paragraphFacts}: could be a list or short takes`,
    };
  }
  return { kind: "prose", sure: true, why: paragraphFacts };
}
