// Shared constants and URL helpers for shareable quote cards (client + server).

export type QuoteCardTheme = "paper" | "poster" | "photo";

export const MAX_QUOTE_LINK_CHARS = 420;

// Riff palette accents (DESIGN-SYSTEM.md)
export const QUOTE_ACCENTS = [
  { hex: "#00FF66", name: "Green", posterSafe: true },
  { hex: "#01EFFC", name: "Cyan", posterSafe: true },
  { hex: "#EECF01", name: "Yellow", posterSafe: true },
  { hex: "#FF6B35", name: "Orange", posterSafe: true },
  { hex: "#C01582", name: "Pink", posterSafe: false },
  { hex: "#955CB5", name: "Purple", posterSafe: false },
] as const;

export const POSTER_ACCENTS = QUOTE_ACCENTS.filter((a) => a.posterSafe);

const ALL_HEX = new Set<string>(QUOTE_ACCENTS.map((a) => a.hex));
const POSTER_HEX = new Set<string>(POSTER_ACCENTS.map((a) => a.hex));

export function normalizeQuoteTheme(
  raw: string | null | undefined
): QuoteCardTheme {
  if (raw === "poster" || raw === "photo" || raw === "paper") return raw;
  return "paper";
}

export function normalizeQuoteAccent(
  raw: string | null | undefined,
  theme: QuoteCardTheme
): string {
  const cleaned = raw ? `#${raw.replace(/^#/, "").toUpperCase()}` : "";
  if (theme === "poster") {
    return POSTER_HEX.has(cleaned) ? cleaned : POSTER_ACCENTS[0].hex;
  }
  return ALL_HEX.has(cleaned) ? cleaned : QUOTE_ACCENTS[0].hex;
}

export function formatQuoteText(raw: string): string {
  const cleaned = raw
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .join("\n")
    .trim();
  if (!cleaned) return "";

  // Browsers serialize selections across <p> elements with "\n\n" between
  // lines. When lyrics or poems are typed one <p> per line (no single "\n"),
  // collapse double-breaks to single line breaks while keeping blank-paragraph
  // stanza gaps ("\n\n\n+") as a single blank line.
  const hasSingleBreak = /(^|[^\n])\n(?!\n)/.test(cleaned);
  let normalized: string;
  if (!hasSingleBreak && cleaned.includes("\n\n")) {
    const lines = cleaned.split(/\n+/).filter(Boolean);
    const avgWords =
      lines.reduce((sum, l) => sum + l.split(/\s+/).length, 0) / lines.length;
    if (lines.length >= 3 || avgWords <= 14) {
      normalized = cleaned
        .replace(/\n{3,}/g, "\u0000")
        .replace(/\n{2}/g, "\n")
        .replace(/\u0000/g, "\n\n");
    } else {
      normalized = cleaned.replace(/\n{3,}/g, "\n\n");
    }
  } else {
    normalized = cleaned.replace(/\n{3,}/g, "\n\n");
  }

  const alreadyQuoted =
    /^["“‘'«]/.test(normalized) && /["”’'»]$/.test(normalized);
  return alreadyQuoted ? normalized : `\u201C${normalized}\u201D`;
}

export function parseQuoteRange(
  sRaw: string | null | undefined,
  eRaw: string | null | undefined
): { start: number; end: number } | null {
  if (!sRaw || !eRaw) return null;
  if (!/^\d+$/.test(sRaw) || !/^\d+$/.test(eRaw)) return null;
  const start = Number(sRaw);
  const end = Number(eRaw);
  if (
    !Number.isSafeInteger(start) ||
    !Number.isSafeInteger(end) ||
    start < 0 ||
    end <= start ||
    end - start > MAX_QUOTE_LINK_CHARS
  ) {
    return null;
  }
  return { start, end };
}

export interface QuoteLinkParams {
  start: number;
  end: number;
  theme: QuoteCardTheme;
  accent: string;
}

export function buildQuoteShareUrl(
  origin: string,
  pieceId: string,
  params: QuoteLinkParams
): string {
  const base = origin.replace(/\/$/, "");
  const q = new URLSearchParams({
    s: String(params.start),
    e: String(params.end),
    t: params.theme,
    c: params.accent.replace(/^#/, ""),
  });
  return `${base}/p/${pieceId}?${q.toString()}`;
}

export function buildQuoteOgImageUrl(
  origin: string,
  pieceId: string,
  params: QuoteLinkParams
): string {
  const base = origin.replace(/\/$/, "");
  const q = new URLSearchParams({
    pieceId,
    s: String(params.start),
    e: String(params.end),
    t: params.theme,
    c: params.accent.replace(/^#/, ""),
  });
  return `${base}/api/og/quote?${q.toString()}`;
}
