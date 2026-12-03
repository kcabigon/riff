// Reading what people wrote: a piece's paragraphs (the text highlight offsets
// count through), the words used most, and the Spotify songs in it.
import { DomUtils, parseDocument } from "htmlparser2";

const SPOTIFY_SRC =
  /<div[^>]*data-spotify-embed[^>]*>\s*<iframe[^>]+src=["']([^"']+)["']/gi;

export function spotifyEmbeds(html: string): string[] {
  const urls: string[] = [];
  let m;
  SPOTIFY_SRC.lastIndex = 0;
  while ((m = SPOTIFY_SRC.exec(html)) !== null) urls.push(m[1]);
  return urls;
}

// A piece's paragraphs (and headings and list items) as plain text, each
// with where it starts in the piece's whole text: the same text the reader's
// highlight offsets count through
export interface Paragraph {
  text: string;
  offset: number;
}
const BLOCKS = new Set(["p", "h1", "h2", "h3", "h4", "h5", "h6", "li"]);
export function paragraphsOf(html: string): Paragraph[] {
  const doc = parseDocument(html, { decodeEntities: true });
  const fullText = DomUtils.textContent(doc);
  const blocks = DomUtils.findAll(
    (el) =>
      BLOCKS.has(el.name) &&
      // a list item holding paragraphs counts through those instead
      !DomUtils.findOne((child) => BLOCKS.has(child.name), el.children, true),
    doc.children
  );
  const paragraphs: Paragraph[] = [];
  let cursor = 0;
  for (const block of blocks) {
    const text = DomUtils.textContent(block);
    if (!text.trim()) continue;
    const offset = fullText.indexOf(text, cursor);
    if (offset < 0) continue;
    cursor = offset + text.length;
    paragraphs.push({ text, offset });
  }
  return paragraphs;
}

// The paragraph holding a highlight: where its text appears, closest to where
// the reader's highlight said it started (a phrase can repeat in a piece)
export function findParagraph(
  paragraphs: Paragraph[],
  selected: string,
  selectionStart: number | null
): { paragraph: Paragraph; index: number; at: number } | null {
  let best: { paragraph: Paragraph; index: number; at: number } | null = null;
  let bestDistance = Infinity;
  paragraphs.forEach((paragraph, index) => {
    let at = paragraph.text.indexOf(selected);
    while (at >= 0) {
      const distance =
        selectionStart === null
          ? 0
          : Math.abs(paragraph.offset + at - selectionStart);
      if (distance < bestDistance) {
        best = { paragraph, index, at };
        bestDistance = distance;
      }
      at = paragraph.text.indexOf(selected, at + 1);
    }
  });
  return best;
}

// Shortens to about max characters at a word boundary, with an ellipsis
export function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max).replace(/\s+\S*$/, "")}…`;
}

// Everyday words that would crowd out the interesting ones
const STOP_WORDS = new Set(
  (
    "a about above after again against all almost also although am an and any " +
    "are around as at back be because been before being below between both but " +
    "by came can could did do does doing done down during each even ever every " +
    "few for from further get gets getting go goes going gone got had has have " +
    "having he her here hers herself him himself his how however i if in into is " +
    "it its itself just know knew like made make makes many may me might more most " +
    "much must my myself never new no nor not now of off often on once one only or " +
    "other our ours ourselves out over own really said same say says see seemed " +
    "she should since so some something still such than that the their theirs " +
    "them themselves then there these they thing things this those though through " +
    "to too took under until up upon us very was way we well went were what when " +
    "where which while who whom whose why will with without would yet you your " +
    "yours yourself yourselves im ive id ill youre youve dont didnt doesnt isnt " +
    "wasnt arent werent cant couldnt wouldnt shouldnt wont thats theres whats " +
    "lets let theyre weve wed two three first last gotten time times year " +
    "day hour minute week month high low full right left place always " +
    "everything anything nothing feel felt long big little good great best " +
    "better specific provides another next around away bit lot lots part " +
    "kind sure maybe yes yeah ever whole enough end start started across " +
    "come comes coming"
  ).split(" ")
);

export function topWordsOf(
  paragraphsByPiece: Map<string, Paragraph[]>
): { word: string; count: number }[] {
  const counts = new Map<string, number>();
  const piecesWith = new Map<string, Set<string>>();
  for (const [pieceId, paragraphs] of paragraphsByPiece) {
    const text = paragraphs
      .map((p) => p.text)
      .join(" ")
      .toLowerCase()
      .replace(/[’‘]/g, "'");
    for (const raw of text.match(/[a-z][a-z']*[a-z]/g) ?? []) {
      // "dad's" counts as "dad"; "don't" becomes "dont" (a stop word)
      const word = raw.replace(/'s$/, "").replace(/'/g, "");
      if (
        word.length < 3 ||
        STOP_WORDS.has(word) ||
        (word.endsWith("s") && STOP_WORDS.has(word.slice(0, -1)))
      )
        continue;
      counts.set(word, (counts.get(word) ?? 0) + 1);
      const seen = piecesWith.get(word) ?? new Set<string>();
      seen.add(pieceId);
      piecesWith.set(word, seen);
    }
  }
  // A word and its plural count together, shown in whichever form was used
  // more ("kids" over "kid", "Dodgers" over "Dodger")
  const shown = new Map<string, string>();
  for (const [word, n] of [...counts.entries()]) {
    const singular = word.endsWith("s") ? word.slice(0, -1) : null;
    if (singular && counts.has(singular)) {
      const singularCount = counts.get(singular)!;
      shown.set(singular, n > singularCount ? word : singular);
      counts.set(singular, singularCount + n);
      counts.delete(word);
      const into = piecesWith.get(singular)!;
      piecesWith.get(word)?.forEach((id) => into.add(id));
    }
  }
  return [...counts.entries()]
    .filter(
      ([word]) =>
        !STOP_WORDS.has(word) && (piecesWith.get(word)?.size ?? 0) >= 2
    )
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 25)
    .map(([word, count]) => ({ word: shown.get(word) ?? word, count }));
}
