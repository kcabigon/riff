import { Parser } from "htmlparser2";

// Turns our transactional HTML emails into clean plain-text fallbacks for
// Resend's multipart `text` field. Skips <head>, <style>, <script>, and the
// hidden inbox preheader (display:none / mso-hide:all), preserves paragraph
// rhythm, and renders links as `Label (url)` unless the label is already the
// URL or empty (such as a linked cover image).

const SKIP_TAGS = new Set(["head", "style", "script", "title"]);
const BLOCK_BREAK_TAGS = new Set([
  "p",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "tr",
  "div",
  "li",
  "blockquote",
]);

function isHiddenStyle(style: string | undefined): boolean {
  if (!style) return false;
  const normalized = style.replace(/\s+/g, "").toLowerCase();
  return (
    normalized.includes("display:none") || normalized.includes("mso-hide:all")
  );
}

export function htmlToPlainText(html: string): string {
  const chunks: string[] = [];
  let skipDepth = 0;
  let linkHref: string | null = null;
  let linkText = "";

  const pushBreak = (double = false) => {
    const marker = double ? "\n\n" : "\n";
    if (chunks.length === 0) return;
    chunks.push(marker);
  };

  const parser = new Parser(
    {
      onopentag(name, attribs) {
        if (skipDepth > 0) {
          skipDepth++;
          return;
        }
        if (SKIP_TAGS.has(name) || isHiddenStyle(attribs.style)) {
          skipDepth = 1;
          return;
        }
        if (name === "br") {
          if (linkHref !== null) linkText += "\n";
          else pushBreak(false);
          return;
        }
        if (name === "a" && attribs.href) {
          linkHref = attribs.href;
          linkText = "";
          return;
        }
        if (BLOCK_BREAK_TAGS.has(name)) {
          pushBreak(name === "p" || /^h[1-6]$/.test(name));
        }
      },
      ontext(raw) {
        if (skipDepth > 0) return;
        // Strip zero-width preheader padding just in case and collapse runs.
        const cleaned = raw
          .replace(/[\u034f\u200c\u200b\ufeff]/g, "")
          .replace(/\u00a0/g, " ")
          .replace(/[ \t\r\n]+/g, " ");
        if (!cleaned.trim()) {
          if (
            linkHref !== null &&
            linkText.length > 0 &&
            !linkText.endsWith(" ")
          ) {
            linkText += " ";
          } else if (
            linkHref === null &&
            chunks.length > 0 &&
            !/[\s\n]$/.test(chunks[chunks.length - 1])
          ) {
            chunks.push(" ");
          }
          return;
        }
        if (linkHref !== null) {
          linkText += cleaned;
        } else {
          chunks.push(cleaned);
        }
      },
      onclosetag(name) {
        if (skipDepth > 0) {
          skipDepth--;
          return;
        }
        if (name === "a" && linkHref !== null) {
          const label = linkText.trim();
          const href = linkHref.trim();
          if (label && href && label !== href) {
            chunks.push(`${label} (${href})`);
          } else if (label) {
            chunks.push(label);
          }
          // Empty label (e.g. an <a> wrapping a cover <img>) adds nothing.
          linkHref = null;
          linkText = "";
          return;
        }
        if (BLOCK_BREAK_TAGS.has(name)) {
          pushBreak(name === "p" || /^h[1-6]$/.test(name));
        }
      },
    },
    { decodeEntities: true }
  );

  parser.write(html);
  parser.end();

  return chunks
    .join("")
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
