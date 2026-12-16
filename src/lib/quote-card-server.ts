// Server-only plain-text quote extraction for dynamic OG quote cards.
// Walks the parsed HTML counting only text-node characters (matching
// ReadOnlyEditor / Range textContent offsets) while preserving <br> and
// paragraph line breaks inside the sliced quote.

import { parseDocument } from "htmlparser2";
import type { AnyNode, Element } from "domhandler";
import { MAX_QUOTE_LINK_CHARS } from "./quote-card";

const BLOCK_TAGS = new Set([
  "p",
  "div",
  "li",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "blockquote",
]);

function isElement(node: AnyNode): node is Element {
  return node.type === "tag" || node.type === "script" || node.type === "style";
}

export function extractQuoteFromHtml(
  html: string,
  start: number,
  end: number
): string | null {
  if (
    !Number.isSafeInteger(start) ||
    !Number.isSafeInteger(end) ||
    start < 0 ||
    end <= start ||
    end - start > MAX_QUOTE_LINK_CHARS
  ) {
    return null;
  }

  const doc = parseDocument(html, { decodeEntities: true });
  let pos = 0;
  let out = "";
  let started = false;
  let pendingBreaks = 0;

  const walk = (node: AnyNode) => {
    if (pos >= end) return;

    if (node.type === "text") {
      const data = node.data;
      const nodeStart = pos;
      const nodeEnd = pos + data.length;
      pos = nodeEnd;

      if (nodeEnd <= start || nodeStart >= end) return;

      const sliceStart = Math.max(0, start - nodeStart);
      const sliceEnd = Math.min(data.length, end - nodeStart);
      const chunk = data.slice(sliceStart, sliceEnd);
      if (!chunk) return;

      if (started && pendingBreaks > 0) {
        // Keep up to 3 breaks so blank <p></p> stanza gaps stay distinct from
        // adjacent <p> lines before formatQuoteText normalizes them
        out += "\n".repeat(Math.min(pendingBreaks, 3));
      }
      pendingBreaks = 0;
      started = true;
      out += chunk;
      return;
    }

    if (isElement(node)) {
      if (node.name === "br") {
        if (started) pendingBreaks = Math.max(pendingBreaks, 1);
        return;
      }

      const isBlock = BLOCK_TAGS.has(node.name);
      if (isBlock && started) {
        pendingBreaks += 1;
      }
      for (const child of node.children) {
        walk(child);
        if (pos >= end) return;
      }
      if (isBlock && started) {
        pendingBreaks = Math.max(pendingBreaks, 1);
      }
      return;
    }

    if ("children" in node && Array.isArray(node.children)) {
      for (const child of node.children) {
        walk(child);
        if (pos >= end) return;
      }
    }
  };

  walk(doc);

  const trimmed = out.trim();
  return trimmed.length > 0 ? trimmed : null;
}
