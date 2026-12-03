// Deals one piece's writing onto magazine pages: two columns to a page,
// paragraphs split between columns and pages line by line, landscape photos
// held for the top of the next page where they run across both columns.
//
// It works on real DOM: every block is a copy of what the read-only editor
// rendered (so it is already safe markup), measured in a hidden column of the
// same width and type as a page's.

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
  // page (shorter when a headline sits above them)
  columnHeight: number;
  firstColumnHeight: number;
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
// Space under a photo that spans the page, before the columns start
const SPANNER_GAP = 24;

function isBlank(block: HTMLElement): boolean {
  return (
    block.tagName === "P" &&
    !block.textContent?.trim() &&
    !block.querySelector("img, iframe")
  );
}

function imageOf(block: HTMLElement): HTMLImageElement | null {
  if (block.tagName === "IMG") return block as HTMLImageElement;
  if (block.tagName === "FIGURE") return block.querySelector("img");
  return null;
}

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
  tail.classList.remove("mb-lead");
  return tail;
}

export function paginatePiece({
  source,
  columnMeasurer,
  spanMeasurer,
  columnHeight,
  firstColumnHeight,
  imageSizes,
  ending,
  after,
}: PaginateOptions): TextPage[] {
  // Copies of the blocks, with image sizes set so they lay out at once
  const queue: HTMLElement[] = [];
  const copies: HTMLElement[] = [];
  for (const child of source.children) {
    const copy = child.cloneNode(true) as HTMLElement;
    // A list goes in item by item, so a long one can run across columns
    const items =
      copy.tagName === "UL" || copy.tagName === "OL" ? [...copy.children] : [];
    if (items.length > 1) {
      items.forEach((item, index) => {
        const one = copy.cloneNode(false) as HTMLElement;
        if (copy.tagName === "OL") {
          const start = Number(copy.getAttribute("start") ?? 1);
          one.setAttribute("start", String(start + index));
        }
        if (index > 0) one.classList.add("mb-list-more");
        one.appendChild(item);
        copies.push(one);
      });
    } else {
      copies.push(copy);
    }
  }
  for (const block of copies) {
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
    queue.push(block);
  }
  // Blank lines at the start and end add nothing on a page
  while (queue.length && isBlank(queue[0])) queue.shift();
  while (queue.length && isBlank(queue[queue.length - 1])) queue.pop();
  const lead = queue.find((b) => b.tagName === "P" && !isBlank(b));
  if (lead === queue[0]) lead?.classList.add("mb-lead");
  if (ending) {
    const last = queue[queue.length - 1];
    if (last?.tagName === "P") last.appendChild(ending);
    else queue.push(ending);
  }
  if (after) queue.push(after);

  const pages: TextPage[] = [];
  const spanners: HTMLElement[] = [];
  // Photos that didn't fit where they fell. The text carries on underneath
  // and the photo opens the next column, so no column is left half empty.
  const floats: HTMLElement[] = [];
  let page: TextPage = { spanner: null, columns: [[], []] };
  let column = 0;
  let height = firstColumnHeight;

  const startPage = () => {
    page = { spanner: spanners.shift() ?? null, columns: [[], []] };
    column = 0;
    height = pages.length === 0 ? firstColumnHeight : columnHeight;
    if (page.spanner) {
      spanMeasurer.replaceChildren(page.spanner);
      height -= spanMeasurer.offsetHeight + SPANNER_GAP;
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
  const fits = () => columnMeasurer.offsetHeight <= height + 0.5;
  const keep = (block: HTMLElement) => page.columns[column].push(block);

  startPage();

  while (queue.length || floats.length) {
    if (!queue.length) {
      nextColumn();
      continue;
    }
    const block = queue.shift() as HTMLElement;
    const columnIsEmpty = page.columns[column].length === 0;

    // No blank line at the top of a column, and no two in a row
    if (isBlank(block)) {
      const previous = page.columns[column].at(-1);
      if (columnIsEmpty || (previous && isBlank(previous))) continue;
    }

    // A landscape photo waits for the top of the next page
    const img = imageOf(block);
    if (img) {
      const size = imageSizes.get(img.getAttribute("src") ?? "");
      if (size && size.width / size.height >= SPANNER_MIN_ASPECT) {
        block.classList.add("mb-spanner");
        // If nothing is on this page yet, it can open this one
        if (
          !page.spanner &&
          column === 0 &&
          columnIsEmpty &&
          pages.length > 0
        ) {
          spanners.push(block);
          startPage();
        } else {
          spanners.push(block);
        }
        continue;
      }
    }

    columnMeasurer.appendChild(block);
    if (fits()) {
      keep(block);
      continue;
    }

    // It doesn't fit. A paragraph can be split at a line; anything else moves
    // on whole.
    if (block.tagName === "P" && !isBlank(block)) {
      const tops = lineTops(block);
      const measurerTop = columnMeasurer.getBoundingClientRect().top;
      const lineHeight =
        tops.length > 1
          ? tops[1] - tops[0]
          : block.getBoundingClientRect().height;
      const room = tops.filter(
        (top) => top - measurerTop + lineHeight <= height + 0.5
      ).length;
      const linesHere =
        tops.length - room < MIN_LINES ? tops.length - MIN_LINES : room;
      if (linesHere >= MIN_LINES) {
        const tail = splitAfterLines(block, linesHere);
        if (tail) {
          keep(block);
          queue.unshift(tail);
          nextColumn();
          continue;
        }
      }
    }

    columnMeasurer.removeChild(block);
    if (img && !columnIsEmpty) {
      floats.push(block);
      continue;
    }
    if (columnIsEmpty) {
      // Taller than a whole column: it gets the column and is held to it
      block.classList.add("mb-oversize");
      block.style.maxHeight = `${height}px`;
      keep(block);
      nextColumn();
    } else {
      queue.unshift(block);
      nextColumn();
    }
  }

  // Photos still waiting get pages of their own
  if (page.spanner || page.columns[0].length || page.columns[1].length) {
    pages.push(page);
  }
  while (spanners.length) {
    pages.push({ spanner: spanners.shift() ?? null, columns: [[], []] });
  }
  columnMeasurer.replaceChildren();
  return pages;
}
