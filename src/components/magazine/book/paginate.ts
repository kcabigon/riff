// Deals one piece's writing onto magazine pages, two columns to a page.
//
// It works on real DOM: every block is a copy of what the read-only editor
// rendered (so it is already safe markup), measured in a hidden column of the
// same width and type as a page's.
//
// THE RULES (what makes a page come out clean every time)
//
//  1. One line grid. Every column is a whole number of lines tall, and
//     everything that isn't running text (photos, pull quotes, breaks) is
//     sized to a whole number of lines, so the last lines of neighbouring
//     columns always sit level. Photos are trimmed by a few pixels to fit.
//  2. Paragraphs are marked by an indent, not a gap. No indent on the first
//     paragraph or after a subhead, list, pull quote or break.
//  3. Blank lines the writer used as paragraph spacing are dropped. If they
//     were only used here and there, each run of them is one line of space.
//  4. A paragraph may break across columns, but never leaving or carrying
//     fewer than two lines, and never in the middle of a word. A long list
//     item breaks the same way.
//  5. A subhead is never the last thing in a column: it moves on with at
//     least two lines of the text it introduces.
//  6. A break (the writer's divider line) is a small centred mark. It never
//     opens or closes a column; there, the column break does its job.
//  7. A landscape photo and a short pull quote run across both columns, as a
//     band where they fall: the text above is balanced into two level
//     columns, and carries on underneath. If there's no room left for the
//     band and a few lines under it, it opens the next page instead.
//     Other photos sit in a column.
//  8. A photo that doesn't fit where it falls opens the next column and the
//     text carries on beneath it, so no column is left half empty.
//  9. Space at the top or foot of a column is dropped: nothing starts with a
//     gap, and a block isn't pushed on because of the gap that follows it.
// 10. A list runs item by item, so it can cross columns, with a line of
//     space before and after.
// 11. The last page of a piece is balanced: both columns end level instead
//     of one full column and a stub.
// 12. A piece's first large portrait photo gets a page to itself, after the
//     page it falls on. One per piece.
//
// 13. Not every piece is set in two columns. A piece that is mostly videos,
//     or mostly short lines (a list of picks), or a poem of any length, is
//     set in one wide column in larger type: narrow columns would chop it up. Continuous
//     prose gets two. `formatFor` decides, piece by piece.
// 14. A video or music embed runs the full width, like a landscape photo.
// 15. A blank line next to a photo, embed, subhead or break is dropped: those
//     carry their own space.
//
// Every block carries where its text starts in the piece (data-mb-at, a
// count of characters), which is how comments find their words on a page.

// A band of a page: something across both columns (or nothing), then two
// columns of text under it
export interface TextSection {
  // A landscape photo or pull quote across both columns
  spanner: HTMLElement | null;
  // The blocks in the left and right column
  columns: [HTMLElement[], HTMLElement[]];
  // Height of those columns: a whole number of lines
  height: number;
  // Tells the page's bands apart when they're drawn
  key: string;
}

export interface TextPage {
  sections: TextSection[];
  // A photo with the whole page to itself (then there are no sections)
  plate?: HTMLElement;
}

export interface PaginateOptions {
  // The read-only editor's content element; its children are the blocks
  source: HTMLElement;
  // Hidden elements one column wide and one text-block (two columns) wide,
  // styled like a page's, to measure in
  columnMeasurer: HTMLElement;
  spanMeasurer: HTMLElement;
  // Height of a full column, and of the columns on the piece's first text
  // page (shorter when a headline sits above them). Whole numbers of lines.
  columnHeight: number;
  firstColumnHeight: number;
  // Height of one line of text: the grid
  lineHeight: number;
  // Columns to a page: two, or one wide one (rule 13)
  columns: 1 | 2;
  // The piece is mostly short lines (a poem, a list of picks): those sit
  // flush, without a paragraph indent
  shortLines: boolean;
  // The piece is a poem: no drop cap, no indents, a line of space between
  // stanzas
  verse: boolean;
  // Natural size of each image by src, so layout doesn't wait on loading
  imageSizes: Map<string, { width: number; height: number }>;
  // Appended after the last line of the piece (the end mark)
  ending?: HTMLElement;
  // A last block after the writing (the link to comment)
  after?: HTMLElement;
}

// A photo at least this much wider than tall runs across both columns
const SPANNER_MIN_ASPECT = 1.25;
// Fewest lines of a paragraph left at the foot of a column or carried to the
// top of the next
const MIN_LINES = 2;
// Blank lines count as paragraph spacing when they follow at least this
// share of the paragraphs
const SPACING_SHARE = 0.5;
// A photo is never trimmed below this height to fit the grid
const MIN_PHOTO_HEIGHT = 60;
// A quote this short is set large across both columns; a longer one stays
// in its column
const PULL_QUOTE_MAX_LENGTH = 180;
// Fewest lines of text under a band across the page
const MIN_LINES_UNDER_BAND = 4;
// A portrait photo at most this wide for its height, and at least this many
// pixels wide, can take a page to itself
const PLATE_MAX_ASPECT = 0.85;
const PLATE_MIN_WIDTH = 1000;

// A paragraph this short reads as a line, not as prose
const SHORT_PARAGRAPH_WORDS = 20;
const wordsIn = (el: Element) =>
  (el.textContent ?? "").trim().split(/\s+/).filter(Boolean).length;
// A paragraph that opens with a quotation mark: a line of dialogue
const OPENS_WITH_QUOTE = /^\s*["“‘'«]/;

const HEADINGS = new Set(["H1", "H2", "H3"]);
const isHeading = (block: HTMLElement) => HEADINGS.has(block.tagName);
const isList = (block: HTMLElement) =>
  block.tagName === "UL" || block.tagName === "OL";
const isBreak = (block: HTMLElement) => block.classList.contains("mb-break");
const isPullQuote = (block: HTMLElement) =>
  block.tagName === "BLOCKQUOTE" &&
  block.children.length === 1 &&
  (block.textContent?.trim().length ?? 0) > 0 &&
  (block.textContent?.trim().length ?? 0) <= PULL_QUOTE_MAX_LENGTH;

function isBlank(block: HTMLElement): boolean {
  return (
    block.tagName === "P" &&
    !block.textContent?.trim() &&
    !block.querySelector("img, iframe")
  );
}

const isText = (block: HTMLElement) =>
  block.tagName === "P" &&
  !isBlank(block) &&
  !block.classList.contains("mb-after");

// A video or music embed standing on its own (not one inside a list item or
// quote, which stays with its text)
const isEmbed = (block: HTMLElement) =>
  block.tagName === "DIV" && !!block.querySelector(":scope > iframe");

function imageOf(block: HTMLElement): HTMLImageElement | null {
  if (block.tagName === "IMG") return block as HTMLImageElement;
  if (block.tagName === "FIGURE") return block.querySelector("img");
  return null;
}

const LETTER = /\p{L}/u;

// Tops of each rendered line of a block, in order
function lineTops(block: HTMLElement): number[] {
  const range = document.createRange();
  range.selectNodeContents(block);
  const found: number[] = [];
  for (const rect of range.getClientRects()) {
    if (rect.width === 0 && rect.height === 0) continue;
    found.push(rect.top);
  }
  found.sort((a, b) => a - b);
  // Things on one line don't share a top: italics sit a pixel off, and the
  // end mark (a small box) sits well below the letters' tops. Lines are a
  // full line-height apart, so anything within half of that is the same line.
  const lineHeight = parseFloat(getComputedStyle(block).lineHeight) || 20;
  const tops: number[] = [];
  for (const top of found) {
    if (!tops.length || top - tops[tops.length - 1] > lineHeight / 2) {
      tops.push(top);
    }
  }
  return tops;
}

// The first position in the block's text that sits on or below a given line
function positionAtLine(
  block: HTMLElement,
  lineTop: number
): { node: Text; offset: number } | null {
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  while (walker.nextNode()) nodes.push(walker.currentNode as Text);
  const total = nodes.reduce((sum, n) => sum + n.length, 0);

  const locate = (index: number) => {
    let left = index;
    for (const node of nodes) {
      if (left < node.length) return { node, offset: left };
      left -= node.length;
    }
    return null;
  };
  const topAt = (index: number): number => {
    const at = locate(index);
    if (!at) return Infinity;
    const range = document.createRange();
    range.setStart(at.node, at.offset);
    range.setEnd(at.node, Math.min(at.offset + 1, at.node.length));
    const rect = range.getClientRects()[0];
    return rect ? rect.top : -Infinity;
  };

  // Binary search for the first character on the target line
  let low = 0;
  let high = total;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (topAt(mid) >= lineTop - 3) high = mid;
    else low = mid + 1;
  }
  // If the line starts in the middle of a word (the browser hyphenated it),
  // start at the word instead, so no word is cut in two across columns
  const text = nodes.map((node) => node.data).join("");
  if (low > 0 && LETTER.test(text[low - 1]) && LETTER.test(text[low] ?? "")) {
    while (low > 0 && !/\s/.test(text[low - 1])) low -= 1;
  }
  return locate(low);
}

/**
 * Splits a paragraph that is sitting in the measurer after its first `lines`
 * lines. The paragraph keeps the head; the tail is returned as a new
 * paragraph with the same formatting.
 */
function splitAfterLines(
  block: HTMLElement,
  lines: number
): HTMLElement | null {
  const tops = lineTops(block);
  if (lines <= 0 || lines >= tops.length) return null;
  const at = positionAtLine(block, tops[lines]);
  if (!at) return null;
  const range = document.createRange();
  range.setStart(at.node, at.offset);
  range.setEndAfter(block.lastChild as Node);
  const tail = block.cloneNode(false) as HTMLElement;
  tail.appendChild(range.extractContents());

  // The head's last line is a full line, not the end of a paragraph, and the
  // tail doesn't open one
  block.classList.add("mb-split-head");
  tail.classList.add("mb-split-tail");
  tail.classList.remove("mb-lead", "mb-indent", "mb-stanza");
  return tail;
}

/** Copies of the editor's blocks, cleaned up and marked for the page. */
function prepare(
  source: HTMLElement,
  imageSizes: PaginateOptions["imageSizes"],
  shortLines: boolean,
  verse: boolean
): HTMLElement[] {
  let blocks: HTMLElement[] = [];
  // Characters of text before the block, counted as the read page counts
  // them, so a comment's saved position means the same thing here
  let at = 0;
  for (const child of source.children) {
    const copy = child.cloneNode(true) as HTMLElement;
    const startsAt = at;
    at += child.textContent?.length ?? 0;
    copy.dataset.mbAt = String(startsAt);
    if (copy.tagName === "HR") {
      const mark = document.createElement("div");
      mark.className = "mb-break";
      mark.setAttribute("role", "separator");
      blocks.push(mark);
      continue;
    }
    if (isList(copy)) {
      // A list goes in item by item, so a long one can run across columns
      const items = [...copy.children];
      let itemAt = startsAt;
      items.forEach((item, index) => {
        const one = copy.cloneNode(false) as HTMLElement;
        one.dataset.mbAt = String(itemAt);
        itemAt += item.textContent?.length ?? 0;
        if (copy.tagName === "OL") {
          const start = Number(copy.getAttribute("start") ?? 1);
          one.setAttribute("start", String(start + index));
        }
        // (a list straight under a subhead needs no space above it)
        const led = blocks.at(-1);
        if (index === 0 && !(led && isHeading(led))) {
          one.classList.add("mb-list-first");
        }
        if (index === items.length - 1) one.classList.add("mb-list-last");
        one.appendChild(item);
        blocks.push(one);
      });
      continue;
    }
    blocks.push(copy);
  }

  for (const block of blocks) {
    block.removeAttribute("contenteditable");
    for (const img of block.tagName === "IMG"
      ? [block as HTMLImageElement]
      : block.querySelectorAll("img")) {
      const size = imageSizes.get(img.getAttribute("src") ?? "");
      if (size) {
        img.style.aspectRatio = `${size.width} / ${size.height}`;
      }
      // The page decides how big a photo is, not the size set in the editor
      img.style.width = "";
      img.removeAttribute("width");
      img.removeAttribute("height");
    }
  }

  // Blank lines at the start and end add nothing on a page
  while (blocks.length && isBlank(blocks[0])) blocks.shift();
  while (blocks.length && isBlank(blocks[blocks.length - 1])) blocks.pop();

  // Blank lines: paragraph spacing (dropped, the indent does that job) or an
  // occasional pause (one line of space each)
  const paragraphs = blocks.filter(isText).length;
  let runs = 0;
  blocks.forEach((block, index) => {
    if (isBlank(block) && !isBlank(blocks[index - 1])) runs += 1;
  });
  const blanksAreSpacing =
    paragraphs > 1 && runs / (paragraphs - 1) >= SPACING_SHARE;
  // Rule 15: what already stands apart from the text around it
  const standsApart = (block: HTMLElement | undefined) =>
    !!block &&
    (!!imageOf(block) || isEmbed(block) || isHeading(block) || isBreak(block));
  blocks = blocks.filter((block, index) => {
    if (!isBlank(block)) return true;
    if (blanksAreSpacing) return false;
    if (isBlank(blocks[index - 1])) return false;
    const next = blocks.slice(index + 1).find((b) => !isBlank(b));
    return !standsApart(blocks[index - 1]) && !standsApart(next);
  });

  // The first paragraph opens with a drop cap; a paragraph that follows
  // another is indented
  if (!verse && blocks[0] && isText(blocks[0])) {
    blocks[0].classList.add("mb-lead");
  }
  let previous: HTMLElement | null = null;
  for (const block of blocks) {
    // A photo or video sits beside the text's flow, not in it
    if (imageOf(block) || isEmbed(block)) continue;
    // (In a piece of mostly short lines, a poem or a list of picks, a short
    // line sits flush: an indent there reads as a mistake.)
    if (isText(block) && previous && isText(previous)) {
      if (verse) {
        // A poem's paragraphs are its stanzas
        block.classList.add("mb-stanza");
      } else if (!shortLines || wordsIn(block) >= SHORT_PARAGRAPH_WORDS) {
        block.classList.add("mb-indent");
      }
    }
    previous = block;
  }
  return blocks;
}

// The paragraph of a block that may break across columns: the block itself,
// or the one paragraph of a one-item list
function breakableOf(block: HTMLElement): HTMLElement | null {
  if (isText(block)) return block;
  if (!isList(block) || block.children.length !== 1) return null;
  const item = block.children[0];
  const only = item.children.length === 1 ? item.children[0] : null;
  return only?.tagName === "P" ? (only as HTMLElement) : null;
}

/**
 * Splits a block after `lines` lines of its paragraph and returns the rest
 * as a new block. A list item's rest is an unnumbered continuation.
 */
function splitBlock(block: HTMLElement, lines: number): HTMLElement | null {
  const paragraph = breakableOf(block);
  if (!paragraph) return null;
  const tail = splitAfterLines(paragraph, lines);
  if (!tail) return null;
  // The rest starts where the kept part's text ends
  const restAt = String(
    Number(block.dataset.mbAt ?? 0) + (block.textContent?.length ?? 0)
  );
  if (paragraph === block) {
    tail.dataset.mbAt = restAt;
    return tail;
  }
  const list = block.cloneNode(false) as HTMLElement;
  list.dataset.mbAt = restAt;
  const item = block.children[0].cloneNode(false) as HTMLElement;
  item.appendChild(tail);
  list.appendChild(item);
  list.classList.remove("mb-list-first");
  list.classList.add("mb-list-rest");
  // The space after the list now follows the rest
  block.classList.remove("mb-list-last");
  return list;
}

export function paginatePiece({
  source,
  columnMeasurer,
  spanMeasurer,
  columnHeight,
  firstColumnHeight,
  lineHeight,
  columns,
  shortLines,
  verse,
  imageSizes,
  ending,
  after,
}: PaginateOptions): TextPage[] {
  const blocks = prepare(source, imageSizes, shortLines, verse);
  if (ending) {
    const last = blocks[blocks.length - 1];
    if (last?.tagName === "P") last.appendChild(ending);
    else blocks.push(ending);
  }

  const measuredHeight = () => columnMeasurer.getBoundingClientRect().height;
  const marginBelow = (block: Element | null | undefined) =>
    block ? parseFloat(getComputedStyle(block).marginBottom) || 0 : 0;

  // Rule 1: size a block that isn't running text to a whole number of lines.
  // `before` is the column's height without it. A photo is trimmed; anything
  // else gets the difference as space beneath.
  const unsnap = (block: HTMLElement) => {
    if (block.dataset.mbSnap === "trim") {
      const img = imageOf(block);
      if (img) {
        img.style.height = "";
        img.style.width = "";
        img.style.aspectRatio = block.dataset.mbAspect ?? "";
      }
    } else if (block.dataset.mbSnap === "pad") {
      block.style.marginBottom = "";
    }
    delete block.dataset.mbSnap;
    block.classList.remove("mb-oversize");
    block.style.maxHeight = "";
  };
  // Set when a block had to be cut down to fit a column
  let clipped = false;
  const snap = (block: HTMLElement, measure: () => number, before: number) => {
    if (block.tagName === "P" || isHeading(block) || isList(block)) return;
    const over = (measure() - before) % lineHeight;
    if (over < 0.5 || lineHeight - over < 0.5) return;
    const img = imageOf(block);
    const drawn = img?.getBoundingClientRect().height ?? 0;
    if (img && drawn - over >= MIN_PHOTO_HEIGHT) {
      block.dataset.mbSnap = "trim";
      block.dataset.mbAspect = img.style.aspectRatio;
      img.style.aspectRatio = "auto";
      // (its width held, so it isn't stretched back out)
      img.style.width = `${img.getBoundingClientRect().width}px`;
      img.style.height = `${drawn - over}px`;
    } else {
      block.dataset.mbSnap = "pad";
      block.style.marginBottom = `${marginBelow(block) + lineHeight - over}px`;
    }
  };

  const lines = (count: number) => count * lineHeight;
  const blocksOf = (found: TextPage[]) =>
    found.flatMap((p) =>
      p.sections.flatMap((s) => [...s.columns[0], ...s.columns[1]])
    );

  // Height a block takes across both columns, in whole lines
  const spanHeightOf = (block: HTMLElement): number => {
    unsnap(block);
    spanMeasurer.replaceChildren(block);
    const spanHeight = () => spanMeasurer.getBoundingClientRect().height;
    snap(block, spanHeight, 0);
    const taken = Math.round(spanHeight() / lineHeight) * lineHeight;
    spanMeasurer.replaceChildren();
    return taken;
  };
  const sizeOf = (block: HTMLElement) => {
    const img = imageOf(block);
    return img ? imageSizes.get(img.getAttribute("src") ?? "") : undefined;
  };
  // Rule 7: what runs across both columns
  const isSpanning = (block: HTMLElement) => {
    // In one wide column everything already runs the full width
    if (columns === 1) return false;
    if (isPullQuote(block) || isEmbed(block)) return true;
    const size = sizeOf(block);
    return !!size && size.width / size.height >= SPANNER_MIN_ASPECT;
  };
  // Rule 12: what can take a page to itself
  const isPlate = (block: HTMLElement) => {
    const size = sizeOf(block);
    return (
      !!size &&
      size.width >= PLATE_MIN_WIDTH &&
      size.width / size.height <= PLATE_MAX_ASPECT
    );
  };
  let plateUsed = false;
  let sectionCount = 0;

  /**
   * Lays blocks out in columns. `heightOf` gives the column height of each
   * page; with `spanning` off, nothing leaves the columns (no bands across
   * the page, no photo pages).
   */
  const flow = (
    input: HTMLElement[],
    heightOf: (pageIndex: number) => number,
    spanning: boolean
  ): TextPage[] => {
    const queue = [...input];
    const pages: TextPage[] = [];
    // Bands waiting for the top of the next page
    const spanners: HTMLElement[] = [];
    // Rule 8: photos that didn't fit where they fell
    const floats: HTMLElement[] = [];
    // Rule 12: photos waiting for a page of their own
    const plates: HTMLElement[] = [];
    let page: TextPage = { sections: [] };
    let section: TextSection = {
      spanner: null,
      columns: [[], []],
      height: 0,
      key: "",
    };
    let column = 0;
    let height = 0;

    // Starts a band of the page: `avail` is the height left on the page
    const openSection = (avail: number, spanner: HTMLElement | null) => {
      // A band under text keeps a line of space above it
      const gap = page.sections.length > 0 ? lineHeight : 0;
      const taken = spanner ? spanHeightOf(spanner) + gap : 0;
      sectionCount += 1;
      section = {
        spanner,
        columns: [[], []],
        height: avail - taken,
        key: `band-${sectionCount}`,
      };
      page.sections.push(section);
      column = 0;
      height = section.height;
      columnMeasurer.replaceChildren();
    };
    const startPage = (mustTake = false) => {
      page = { sections: [] };
      const avail = heightOf(pages.length);
      let spanner = spanners.shift() ?? null;
      // Under a headline there may be too little room: the band waits a page
      if (
        spanner &&
        !mustTake &&
        pages.length === 0 &&
        avail - spanHeightOf(spanner) < lines(MIN_LINES_UNDER_BAND)
      ) {
        spanners.unshift(spanner);
        spanner = null;
      }
      openSection(avail, spanner);
    };
    const pushPage = () => {
      pages.push(page);
      while (plates.length) {
        pages.push({ sections: [], plate: plates.shift() });
      }
    };
    const nextColumn = () => {
      if (column === 0 && columns === 2) {
        column = 1;
        columnMeasurer.replaceChildren();
      } else {
        pushPage();
        startPage();
      }
      queue.unshift(...floats.splice(0));
    };
    // Rule 9: the gap under the last block doesn't count against the column
    const used = () =>
      measuredHeight() - marginBelow(columnMeasurer.lastElementChild);
    const fits = () => used() <= height + 0.5;
    const keep = (block: HTMLElement) => section.columns[column].push(block);
    const place = (block: HTMLElement) => {
      unsnap(block);
      const before = measuredHeight();
      columnMeasurer.appendChild(block);
      snap(block, measuredHeight, before);
    };

    // Rule 7: puts a band across the page under the text so far, which is
    // balanced into two level columns above it. False if there's no room.
    const band = (block: HTMLElement): boolean => {
      const content = [...section.columns[0], ...section.columns[1]];
      if (!content.length) return false;
      const avail = section.height;
      const taken = spanHeightOf(block) + lineHeight;
      const resume = () =>
        columnMeasurer.replaceChildren(...section.columns[column]);

      columnMeasurer.replaceChildren(...content);
      const estimate =
        Math.ceil(measuredHeight() / 2 / lineHeight) * lineHeight + lineHeight;
      if (avail - estimate - taken < lines(MIN_LINES_UNDER_BAND)) {
        resume();
        return false;
      }
      const balanced = balance(content, avail);
      // Both columns need text above the band: a few lines in one column
      // with nothing beside them isn't a balanced page
      if (
        balanced.columns &&
        balanced.columns[1].length > 0 &&
        avail - balanced.height - taken >= lines(MIN_LINES)
      ) {
        section.columns = balanced.columns;
        section.height = balanced.height;
        queue.unshift(...floats.splice(0));
        openSection(avail - balanced.height, block);
        return true;
      }
      // It didn't work out: lay the text back out at the full height
      const again = flow(balanced.pieces, () => avail, false);
      section.columns = again[0]?.sections[0]?.columns ?? [[], []];
      const overflow = blocksOf(again.slice(1));
      queue.unshift(...overflow);
      column = section.columns[1].length || overflow.length ? 1 : 0;
      resume();
      return false;
    };

    startPage();

    while (queue.length || floats.length) {
      if (!queue.length) {
        nextColumn();
        continue;
      }
      const block = queue.shift() as HTMLElement;
      const columnIsEmpty = section.columns[column].length === 0;

      // No blank line or break at the top of a column
      if ((isBlank(block) || isBreak(block)) && columnIsEmpty) continue;

      const img = imageOf(block);
      if (spanning && !plateUsed && isPlate(block)) {
        plateUsed = true;
        block.classList.add("mb-plate");
        plates.push(block);
        continue;
      }
      if (spanning && isSpanning(block)) {
        block.classList.add("mb-spanner");
        const untouched = column === 0 && columnIsEmpty;
        let placed = false;
        if (untouched && !section.spanner) {
          // Nothing in this band of the page yet: it can open it
          const avail = section.height;
          const gap = page.sections.length > 1 ? lineHeight : 0;
          if (
            avail - spanHeightOf(block) - gap >=
            lines(MIN_LINES_UNDER_BAND)
          ) {
            page.sections.pop();
            openSection(avail, block);
            placed = true;
          }
        } else if (!untouched) {
          placed = band(block);
        }
        if (placed) continue;
        if (img || isEmbed(block)) {
          // A photo or video waits for the top of the next page
          spanners.push(block);
          continue;
        }
        // A quote keeps its place in the reading order: it stays in its
        // column, as a quote there
        block.classList.remove("mb-spanner");
        unsnap(block);
      }

      place(block);
      if (fits()) {
        // Rules 5 and 6: a subhead or break needs two lines of text under it
        const needsCompany = isHeading(block) || isBreak(block);
        const roomBelow = height - measuredHeight();
        if (
          needsCompany &&
          queue.length > 0 &&
          roomBelow < lines(MIN_LINES) - 0.5
        ) {
          columnMeasurer.removeChild(block);
          // A break is simply dropped; the new column is break enough
          if (isHeading(block) && !columnIsEmpty) queue.unshift(block);
          else if (isHeading(block)) {
            place(block);
            keep(block);
            continue;
          }
          nextColumn();
          continue;
        }
        keep(block);
        continue;
      }

      // It doesn't fit. Rule 4: a paragraph can be split at a line; anything
      // else moves on whole.
      const breakable = breakableOf(block);
      if (breakable) {
        const tops = lineTops(breakable);
        const measurerTop = columnMeasurer.getBoundingClientRect().top;
        // A line's drawn top sits a little below the top of its line box, so
        // ask whether its middle is inside the column
        const room = tops.filter(
          (top) => top - measurerTop + lineHeight / 2 <= height
        ).length;
        const linesHere =
          tops.length - room < MIN_LINES ? tops.length - MIN_LINES : room;
        if (linesHere >= MIN_LINES) {
          const tail = splitBlock(block, linesHere);
          if (tail) {
            keep(block);
            queue.unshift(tail);
            nextColumn();
            continue;
          }
        }
      }

      columnMeasurer.removeChild(block);
      if (isBreak(block)) {
        nextColumn();
        continue;
      }
      if (img && !columnIsEmpty) {
        floats.push(block);
        continue;
      }
      if (columnIsEmpty) {
        // Taller than a whole column: it gets the column and is held to it
        unsnap(block);
        clipped = true;
        block.classList.add("mb-oversize");
        block.style.maxHeight = `${Math.max(height, lineHeight)}px`;
        keep(block);
        nextColumn();
      } else {
        // A subhead left at the foot of the column goes with its text
        const kept = section.columns[column];
        const stranded = kept.at(-1);
        if (stranded && isHeading(stranded) && kept.length > 1) {
          kept.pop();
          queue.unshift(stranded, block);
        } else {
          queue.unshift(block);
        }
        nextColumn();
      }
    }

    const hasContent = () =>
      page.sections.some(
        (s) => s.spanner || s.columns[0].length || s.columns[1].length
      );
    // The text has run out with bands still waiting. One goes under the
    // text if there's room on the page (the text balanced above it);
    // otherwise it opens a page of its own.
    while (spanners.length) {
      const content = [...section.columns[0], ...section.columns[1]];
      if (content.length && columns === 2) {
        const avail = section.height;
        const taken = spanHeightOf(spanners[0]) + lineHeight;
        const balanced = balance(content, avail);
        if (balanced.columns && avail - balanced.height - taken >= 0) {
          section.columns = balanced.columns;
          section.height = balanced.height;
          openSection(avail - balanced.height, spanners.shift() ?? null);
          continue;
        }
        // No room: put the text back as it was. The pieces it was cut into
        // can come out a line or two longer; anything past this page goes
        // on pages of its own, ahead of the photo, so no text is ever lost.
        const again = flow(balanced.pieces, () => avail, false);
        section.columns = again[0]?.sections[0]?.columns ?? [[], []];
        pushPage();
        pages.push(...again.slice(1));
        startPage(true);
        continue;
      }
      if (hasContent()) pushPage();
      startPage(true);
    }
    if (hasContent()) pushPage();
    while (plates.length) pages.push({ sections: [], plate: plates.shift() });
    columnMeasurer.replaceChildren();
    return pages;
  };

  // Rule 11: the shortest column height, up to `full`, at which the blocks
  // still fit in two columns. Each try may split paragraphs further; the
  // pieces stay in order, so the next try lays the same text out again.
  const balance = (
    content: HTMLElement[],
    full: number
  ): {
    columns: TextSection["columns"] | null;
    height: number;
    pieces: HTMLElement[];
  } => {
    columnMeasurer.replaceChildren(...content);
    const total = measuredHeight();
    columnMeasurer.replaceChildren();
    let pieces = content;
    let target = Math.max(
      Math.ceil(total / 2 / lineHeight) * lineHeight,
      lines(MIN_LINES)
    );
    for (; target < full; target += lineHeight) {
      clipped = false;
      const attempt = flow(pieces, () => target, false);
      pieces = blocksOf(attempt);
      if (attempt.length === 1 && !clipped) {
        return {
          columns: attempt[0].sections[0].columns,
          height: target,
          pieces,
        };
      }
    }
    return { columns: null, height: full, pieces };
  };

  const pages = flow(
    blocks,
    (pageIndex) => (pageIndex === 0 ? firstColumnHeight : columnHeight),
    true
  );

  // Rule 11: balance the end of the piece: the last columns with text in
  // them, unless a band already sits under them (then they're balanced)
  const lastText = pages.findLast((p) =>
    p.sections.some((sec) => sec.columns[0].length)
  );
  const lastSection = lastText?.sections.at(-1);
  if (
    columns === 2 &&
    lastText &&
    lastSection &&
    lastSection.columns[0].length
  ) {
    const content = [...lastSection.columns[0], ...lastSection.columns[1]];
    const balanced = balance(content, lastSection.height);
    if (balanced.columns) {
      lastSection.columns = balanced.columns;
    } else if (balanced.pieces.length !== content.length) {
      // Nothing shorter worked: lay it out at full height again
      const again = flow(balanced.pieces, () => lastSection.height, false);
      lastSection.columns = again[0]?.sections[0]?.columns ?? [[], []];
      pages.splice(pages.indexOf(lastText) + 1, 0, ...again.slice(1));
    }
  }

  // The closing link goes on last, under the end of the finished text, if
  // that page has a line or two to spare. It is never laid out with the
  // text: it would take a column or page of its own, or cost the last
  // columns their level ends.
  if (after) {
    const endPage = pages.findLast((p) =>
      p.sections.some((sec) => sec.columns[0].length)
    );
    const end = endPage?.sections.findLast((sec) => sec.columns[0].length);
    if (end) {
      const under = end.columns[1].length ? end.columns[1] : end.columns[0];
      columnMeasurer.replaceChildren(...under, after);
      const fits = measuredHeight() <= end.height + 0.5;
      columnMeasurer.replaceChildren();
      if (fits) under.push(after);
    }
  }

  columnMeasurer.replaceChildren();
  return pages;
}

// A poem: at least this many lines, most of them this short
const MIN_LINES_OF_VERSE = 4;
const VERSE_LINE_WORDS = 10;
// Fewest paragraphs before "mostly short lines" means anything
const MIN_PARAGRAPHS_TO_JUDGE = 8;

/**
 * Rule 13: how many columns a piece is set in. One wide column when it has
 * several video or music embeds, or when most of its paragraphs are short
 * lines (dialogue aside); two for continuous prose.
 */
export function formatFor(source: HTMLElement): {
  columns: 1 | 2;
  shortLines: boolean;
  verse: boolean;
} {
  const blocks = [...source.children] as HTMLElement[];
  const manyEmbeds = blocks.filter(isEmbed).length >= 2;
  const lengths = blocks
    .flatMap((block) =>
      block.tagName === "P"
        ? [block]
        : block.tagName === "BLOCKQUOTE" || isList(block)
          ? [...block.querySelectorAll<HTMLElement>("p")]
          : []
    )
    // Dialogue is prose, however short its lines
    .filter((p) => !OPENS_WITH_QUOTE.test(p.textContent ?? ""))
    .map(wordsIn)
    .filter((count) => count > 0)
    .sort((a, b) => a - b);
  const median = (sorted: number[]) => sorted[Math.floor(sorted.length / 2)];

  // Verse: a poem is lines, whether the writer pressed return for each one
  // (separate paragraphs) or held shift (line breaks inside a paragraph).
  // Very short lines, and only a few are needed to tell.
  const lines = blocks
    .flatMap((block) =>
      block.tagName === "P"
        ? [block]
        : block.tagName === "BLOCKQUOTE"
          ? [...block.querySelectorAll<HTMLElement>("p")]
          : []
    )
    .flatMap((p) => p.innerHTML.split(/<br[^>]*>/i))
    .map((html) => html.replace(/<[^>]+>/g, " ").trim())
    .filter((text) => text && !OPENS_WITH_QUOTE.test(text))
    .map((text) => text.split(/\s+/).length)
    .sort((a, b) => a - b);
  const verse =
    lines.length >= MIN_LINES_OF_VERSE && median(lines) <= VERSE_LINE_WORDS;

  const shortLines =
    verse ||
    (lengths.length >= MIN_PARAGRAPHS_TO_JUDGE &&
      median(lengths) < SHORT_PARAGRAPH_WORDS);
  return { columns: manyEmbeds || shortLines ? 1 : 2, shortLines, verse };
}
