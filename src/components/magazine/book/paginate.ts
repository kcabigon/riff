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
//  7. A landscape photo runs across both columns at the top of a page (the
//     next page, if this one has started). Other photos sit in a column.
//  8. A photo that doesn't fit where it falls opens the next column and the
//     text carries on beneath it, so no column is left half empty.
//  9. Space at the top or foot of a column is dropped: nothing starts with a
//     gap, and a block isn't pushed on because of the gap that follows it.
// 10. A list runs item by item, so it can cross columns, with a line of
//     space before and after.
// 11. The last page of a piece is balanced: both columns end level instead
//     of one full column and a stub.

export interface TextPage {
  // A landscape photo across the top of the page, above both columns
  spanner: HTMLElement | null;
  // The blocks in the left and right column
  columns: [HTMLElement[], HTMLElement[]];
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

const HEADINGS = new Set(["H1", "H2", "H3"]);
const isHeading = (block: HTMLElement) => HEADINGS.has(block.tagName);
const isList = (block: HTMLElement) =>
  block.tagName === "UL" || block.tagName === "OL";
const isBreak = (block: HTMLElement) => block.classList.contains("mb-break");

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
  const tops: number[] = [];
  for (const rect of range.getClientRects()) {
    if (rect.width === 0 && rect.height === 0) continue;
    // Rects on one line can differ by a pixel or two (italics, small caps)
    if (!tops.some((top) => Math.abs(top - rect.top) < 4)) tops.push(rect.top);
  }
  return tops.sort((a, b) => a - b);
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
  tail.classList.remove("mb-lead", "mb-indent");
  return tail;
}

/** Copies of the editor's blocks, cleaned up and marked for the page. */
function prepare(
  source: HTMLElement,
  imageSizes: PaginateOptions["imageSizes"]
): HTMLElement[] {
  let blocks: HTMLElement[] = [];
  for (const child of source.children) {
    const copy = child.cloneNode(true) as HTMLElement;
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
      items.forEach((item, index) => {
        const one = copy.cloneNode(false) as HTMLElement;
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
  blocks = blocks.filter((block, index) => {
    if (!isBlank(block)) return true;
    if (blanksAreSpacing) return false;
    return !isBlank(blocks[index - 1]);
  });

  // The first paragraph opens with a drop cap; a paragraph that follows
  // another is indented
  if (blocks[0] && isText(blocks[0])) blocks[0].classList.add("mb-lead");
  let previous: HTMLElement | null = null;
  for (const block of blocks) {
    // A photo sits beside the text's flow, not in it
    if (imageOf(block)) continue;
    if (isText(block) && previous && isText(previous)) {
      block.classList.add("mb-indent");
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
  if (!tail || paragraph === block) return tail;
  const list = block.cloneNode(false) as HTMLElement;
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
  imageSizes,
  ending,
  after,
}: PaginateOptions): TextPage[] {
  const blocks = prepare(source, imageSizes);
  if (ending) {
    const last = blocks[blocks.length - 1];
    if (last?.tagName === "P") last.appendChild(ending);
    else blocks.push(ending);
  }
  if (after) blocks.push(after);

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
      img.style.height = `${drawn - over}px`;
    } else {
      block.dataset.mbSnap = "pad";
      block.style.marginBottom = `${marginBelow(block) + lineHeight - over}px`;
    }
  };

  /**
   * Lays blocks out in columns. `heightOf` gives the column height of each
   * page; with `spanning` off, landscape photos are treated like any other.
   */
  const flow = (
    input: HTMLElement[],
    heightOf: (pageIndex: number) => number,
    spanning: boolean
  ): TextPage[] => {
    const queue = [...input];
    const pages: TextPage[] = [];
    const spanners: HTMLElement[] = [];
    // Rule 8: photos that didn't fit where they fell
    const floats: HTMLElement[] = [];
    let page: TextPage = { spanner: null, columns: [[], []] };
    let column = 0;
    let height = 0;

    const startPage = () => {
      page = { spanner: spanners.shift() ?? null, columns: [[], []] };
      column = 0;
      height = heightOf(pages.length);
      if (page.spanner) {
        unsnap(page.spanner);
        spanMeasurer.replaceChildren(page.spanner);
        const spanHeight = () => spanMeasurer.getBoundingClientRect().height;
        snap(page.spanner, spanHeight, 0);
        height -= Math.round(spanHeight() / lineHeight) * lineHeight;
        spanMeasurer.replaceChildren();
      }
      columnMeasurer.replaceChildren();
    };
    const nextColumn = () => {
      if (column === 0) {
        column = 1;
        columnMeasurer.replaceChildren();
      } else {
        pages.push(page);
        startPage();
      }
      queue.unshift(...floats.splice(0));
    };
    // Rule 9: the gap under the last block doesn't count against the column
    const used = () =>
      measuredHeight() - marginBelow(columnMeasurer.lastElementChild);
    const fits = () => used() <= height + 0.5;
    const keep = (block: HTMLElement) => page.columns[column].push(block);
    const place = (block: HTMLElement) => {
      unsnap(block);
      const before = measuredHeight();
      columnMeasurer.appendChild(block);
      snap(block, measuredHeight, before);
    };

    startPage();

    while (queue.length || floats.length) {
      if (!queue.length) {
        nextColumn();
        continue;
      }
      const block = queue.shift() as HTMLElement;
      const columnIsEmpty = page.columns[column].length === 0;

      // No blank line or break at the top of a column
      if ((isBlank(block) || isBreak(block)) && columnIsEmpty) continue;

      // Rule 7: a landscape photo waits for the top of a page
      const img = imageOf(block);
      if (img && spanning) {
        const size = imageSizes.get(img.getAttribute("src") ?? "");
        if (size && size.width / size.height >= SPANNER_MIN_ASPECT) {
          block.classList.add("mb-spanner");
          spanners.push(block);
          // If nothing is on this page yet, it can open this one
          if (!page.spanner && column === 0 && columnIsEmpty && pages.length) {
            startPage();
          }
          continue;
        }
      }

      place(block);
      if (fits()) {
        // Rules 5 and 6: a subhead or break needs two lines of text under it
        const needsCompany = isHeading(block) || isBreak(block);
        const roomBelow = height - measuredHeight();
        if (
          needsCompany &&
          queue.length > 0 &&
          roomBelow < MIN_LINES * lineHeight - 0.5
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
        block.style.maxHeight = `${height}px`;
        keep(block);
        nextColumn();
      } else {
        // A subhead left at the foot of the column goes with its text
        const stranded = page.columns[column].at(-1);
        if (
          stranded &&
          isHeading(stranded) &&
          page.columns[column].length > 1
        ) {
          page.columns[column].pop();
          queue.unshift(stranded, block);
        } else {
          queue.unshift(block);
        }
        nextColumn();
      }
    }

    if (page.spanner || page.columns[0].length || page.columns[1].length) {
      pages.push(page);
    }
    // Photos still waiting get pages of their own
    while (spanners.length) {
      startPage();
      pages.push(page);
    }
    columnMeasurer.replaceChildren();
    return pages;
  };

  const heightOf = (pageIndex: number) =>
    pageIndex === 0 ? firstColumnHeight : columnHeight;
  const pages = flow(blocks, heightOf, true);

  // Rule 11: balance the last page. Find the shortest column height at which
  // its blocks still fit in two columns.
  const last = pages.at(-1);
  if (last && last.columns[0].length) {
    const content = [...last.columns[0], ...last.columns[1]];
    columnMeasurer.replaceChildren();
    let full = heightOf(pages.length - 1);
    if (last.spanner) {
      spanMeasurer.replaceChildren(last.spanner);
      full -=
        Math.round(spanMeasurer.getBoundingClientRect().height / lineHeight) *
        lineHeight;
      spanMeasurer.replaceChildren();
    }
    for (const block of content) columnMeasurer.appendChild(block);
    const total = measuredHeight();
    columnMeasurer.replaceChildren();

    let target = Math.max(
      Math.ceil(total / 2 / lineHeight) * lineHeight,
      MIN_LINES * lineHeight
    );
    // Each try may split paragraphs further; the pieces stay in order, so
    // the next try just lays the same text out again
    let pieces = content;
    for (; target < full; target += lineHeight) {
      clipped = false;
      const attempt = flow(pieces, () => target, false);
      if (attempt.length === 1 && !clipped) {
        last.columns = attempt[0].columns;
        break;
      }
      pieces = attempt.flatMap((p) => [...p.columns[0], ...p.columns[1]]);
    }
    if (target >= full && pieces !== content) {
      // Nothing shorter worked: lay it out at full height again
      const again = flow(pieces, () => full, false);
      last.columns = again[0].columns;
      for (const extra of again.slice(1)) pages.push(extra);
    }
  }

  columnMeasurer.replaceChildren();
  return pages;
}
