"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { domToBlob } from "modern-screenshot";
import Modal from "@/components/shared/Modal";
import PrimaryButton from "@/components/PrimaryButton";
import SecondaryButton from "@/components/SecondaryButton";
import RiffMark from "@/components/shared/RiffMark";
import { saveImage } from "@/components/wrapped/save-image";
import {
  MAX_QUOTE_LINK_CHARS,
  POSTER_ACCENTS,
  QUOTE_ACCENTS,
  buildQuoteShareUrl,
  formatQuoteText,
  type QuoteCardTheme,
} from "@/lib/quote-card";

export interface QuoteCardContext {
  pieceId: string;
  pieceTitle: string;
  authorName: string;
  authorAvatarUrl: string | null;
  authorId: string;
  coverImage?: string | null;
  clubName?: string | null;
  volumeNumber?: number | null;
  isPublic?: boolean;
  isAuthor?: boolean;
}

type CardTheme = QuoteCardTheme;
type CardRatio = "card" | "story";

const DIMENSIONS: Record<CardRatio, { width: number; height: number }> = {
  // 4:5 (1080×1350 at 3x) — ideal for group chats, iMessage, Slack, feeds
  card: { width: 360, height: 450 },
  // 9:16 (1080×1920 at 3x) — full phone screen / Stories
  story: { width: 360, height: 640 },
};

const EXPORT_SCALE = 3;
const ASSET_TIMEOUT_MS = 8000;

const ALL_ACCENTS = QUOTE_ACCENTS;

function initialFontSize(text: string, ratio: CardRatio): number {
  const formatted = formatQuoteText(text);
  const len = formatted.length;
  const lineCount = formatted.split("\n").length;
  let size: number;
  if (ratio === "story") {
    if (len <= 60) size = 32;
    else if (len <= 120) size = 27;
    else if (len <= 200) size = 23;
    else if (len <= 320) size = 19;
    else size = 16;
  } else {
    if (len <= 55) size = 29;
    else if (len <= 110) size = 24;
    else if (len <= 185) size = 20;
    else if (len <= 280) size = 17;
    else size = 15;
  }
  if (lineCount >= 7) return Math.min(size, ratio === "story" ? 20 : 16);
  if (lineCount >= 5) return Math.min(size, ratio === "story" ? 23 : 18);
  return size;
}

function authorInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0][0].toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function quoteFileName(authorName: string, pieceTitle: string): string {
  const slug = [authorName, pieceTitle]
    .join("-")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return `${slug || "riff"}-quote.png`;
}

async function assetsLoaded(node: HTMLElement): Promise<void> {
  const images = [...node.querySelectorAll("img")];
  images.forEach((img) => {
    img.loading = "eager";
  });
  const loaded = Promise.all([
    document.fonts.ready,
    ...images.map((img) =>
      img.complete
        ? Promise.resolve()
        : new Promise<void>((resolve) => {
            img.addEventListener("load", () => resolve(), { once: true });
            img.addEventListener("error", () => resolve(), { once: true });
          })
    ),
  ]);
  await Promise.race([
    loaded,
    new Promise<void>((resolve) =>
      window.setTimeout(resolve, ASSET_TIMEOUT_MS)
    ),
  ]);
}

function QuoteCardArtwork({
  quote,
  context,
  theme,
  accent,
  ratio,
  fontSize,
  quoteBoxRef,
  quoteTextRef,
  avatarBroken,
  onAvatarError,
  coverBroken,
  onCoverError,
}: {
  quote: string;
  context: QuoteCardContext;
  theme: CardTheme;
  accent: string;
  ratio: CardRatio;
  fontSize: number;
  quoteBoxRef?: React.RefObject<HTMLDivElement | null>;
  quoteTextRef?: React.RefObject<HTMLParagraphElement | null>;
  avatarBroken: boolean;
  onAvatarError: () => void;
  coverBroken: boolean;
  onCoverError: () => void;
}) {
  const { width, height } = DIMENSIONS[ratio];
  const isPhoto = theme === "photo" && !!context.coverImage && !coverBroken;
  const isPoster = theme === "poster";

  const ink = isPhoto ? "#FFFFFF" : "#000000";
  const mutedInk = isPhoto
    ? "rgba(255, 255, 255, 0.72)"
    : isPoster
      ? "rgba(0, 0, 0, 0.7)"
      : "#808080";
  const ruleColor = isPhoto ? "rgba(255, 255, 255, 0.35)" : "#000000";
  const quoteBarColor = isPoster ? "#000000" : accent;
  const background = isPhoto ? "#000000" : isPoster ? accent : "#FFFFFF";

  const kickerParts: string[] = [];
  if (context.clubName) kickerParts.push(context.clubName);
  if (context.volumeNumber != null) {
    kickerParts.push(`Vol. ${context.volumeNumber}`);
  }
  const kicker = kickerParts.length > 0 ? kickerParts.join(" · ") : "Riff";
  const displayQuote = formatQuoteText(quote);

  return (
    <div
      style={{
        position: "relative",
        width,
        height,
        background,
        color: ink,
        boxSizing: "border-box",
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
        fontFamily: "var(--font-dm-sans), sans-serif",
      }}
    >
      {/* Cover photo backdrop for Photo theme */}
      {isPhoto && context.coverImage && (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={context.coverImage}
            alt=""
            crossOrigin="anonymous"
            onError={onCoverError}
            style={{
              position: "absolute",
              inset: 0,
              width: "100%",
              height: "100%",
              objectFit: "cover",
            }}
          />
          <div
            style={{
              position: "absolute",
              inset: 0,
              background:
                "linear-gradient(180deg, rgba(0,0,0,0.58) 0%, rgba(0,0,0,0.72) 55%, rgba(0,0,0,0.88) 100%)",
            }}
          />
        </>
      )}

      {/* Top accent edge strip on Paper & Photo themes */}
      {!isPoster && (
        <div
          style={{
            position: "relative",
            zIndex: 1,
            height: 8,
            width: "100%",
            background: accent,
            flexShrink: 0,
          }}
        />
      )}

      {/* Inner editorial frame */}
      <div
        style={{
          position: "relative",
          zIndex: 1,
          flex: 1,
          minHeight: 0,
          padding: ratio === "story" ? "30px 28px 28px" : "24px 28px 24px",
          display: "flex",
          flexDirection: "column",
          boxSizing: "border-box",
        }}
      >
        {/* Header kicker + RiffMark */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            paddingBottom: 14,
            borderBottom: `2px solid ${ruleColor}`,
            flexShrink: 0,
          }}
        >
          <span
            style={{
              fontSize: 10,
              fontWeight: 700,
              letterSpacing: "0.14em",
              textTransform: "uppercase",
              color: ink,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {kicker}
          </span>
          <span style={{ flexShrink: 0, display: "flex" }}>
            <RiffMark width={18} />
          </span>
        </div>

        {/* Quote body */}
        <div
          ref={quoteBoxRef}
          style={{
            flex: 1,
            minHeight: 0,
            display: "flex",
            alignItems: "center",
            padding: ratio === "story" ? "28px 0" : "20px 0",
            overflow: "hidden",
          }}
        >
          <p
            ref={quoteTextRef}
            style={{
              margin: 0,
              paddingLeft: 16,
              borderLeft: `4px solid ${quoteBarColor}`,
              fontFamily: "var(--font-playfair), Georgia, serif",
              fontSize: `${fontSize}px`,
              fontWeight: 400,
              lineHeight: 1.38,
              color: ink,
              whiteSpace: "pre-line",
              overflowWrap: "break-word",
            }}
          >
            {displayQuote}
          </p>
        </div>

        {/* Attribution footer */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            paddingTop: 14,
            borderTop: `2px solid ${ruleColor}`,
            flexShrink: 0,
          }}
        >
          {/* Author avatar (plain img for reliable PNG export) */}
          <div
            style={{
              width: 34,
              height: 34,
              borderRadius: "64px",
              border: `2px solid ${isPhoto ? "#FFFFFF" : "#000000"}`,
              boxShadow: isPhoto ? "none" : "2px 2px 0px 0px #000000",
              background: isPoster ? "#FFFFFF" : accent,
              color: "#000000",
              overflow: "hidden",
              flexShrink: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontFamily: "var(--font-dm-serif-text), Georgia, serif",
              fontSize: 13,
              fontWeight: 400,
            }}
          >
            {context.authorAvatarUrl && !avatarBroken ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={context.authorAvatarUrl}
                alt=""
                crossOrigin="anonymous"
                onError={onAvatarError}
                style={{
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                  display: "block",
                }}
              />
            ) : (
              authorInitials(context.authorName)
            )}
          </div>

          <div style={{ flex: 1, minWidth: 0 }}>
            <div
              style={{
                fontSize: 13,
                fontWeight: 700,
                lineHeight: 1.25,
                color: ink,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {context.authorName}
            </div>
            <div
              style={{
                fontFamily: "var(--font-playfair), Georgia, serif",
                fontStyle: "italic",
                fontSize: 12,
                lineHeight: 1.3,
                color: mutedInk,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {context.pieceTitle || "Untitled"}
            </div>
          </div>

          <span
            style={{
              fontSize: 9,
              fontWeight: 700,
              letterSpacing: "0.1em",
              textTransform: "uppercase",
              color: mutedInk,
              flexShrink: 0,
            }}
          >
            letsriff.app
          </span>
        </div>
      </div>
    </div>
  );
}

interface QuoteCardModalProps {
  isOpen: boolean;
  quote: string;
  range?: { start: number; end: number } | null;
  context: QuoteCardContext;
  onPublicEnabled?: () => void;
  onClose: () => void;
}

export default function QuoteCardModal({
  isOpen,
  quote,
  range,
  context,
  onPublicEnabled,
  onClose,
}: QuoteCardModalProps) {
  const hasCover = !!context.coverImage;
  const [theme, setTheme] = useState<CardTheme>(() =>
    hasCover ? "photo" : "paper"
  );
  const [accent, setAccent] = useState<string>("#00FF66");
  const [ratio, setRatio] = useState<CardRatio>("card");
  const [fontSize, setFontSize] = useState<number>(() =>
    initialFontSize(quote, "card")
  );
  const [avatarBroken, setAvatarBroken] = useState(false);
  const [coverBroken, setCoverBroken] = useState(false);
  const [publicEnabled, setPublicEnabled] = useState(Boolean(context.isPublic));
  const [enablingPublic, setEnablingPublic] = useState(false);

  const [renderState, setRenderState] = useState<
    "preparing" | "ready" | "failed"
  >("preparing");
  const [copiedImage, setCopiedImage] = useState(false);
  const [copiedText, setCopiedText] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [canCopyImage, setCanCopyImage] = useState(false);

  const previewStageRef = useRef<HTMLDivElement>(null);
  const captureRef = useRef<HTMLDivElement>(null);
  const quoteBoxRef = useRef<HTMLDivElement>(null);
  const quoteTextRef = useRef<HTMLParagraphElement>(null);
  const blobRef = useRef<Blob | null>(null);
  const renderSeq = useRef(0);
  const [previewScale, setPreviewScale] = useState(1);

  const dims = DIMENSIONS[ratio];
  const palette = theme === "poster" ? POSTER_ACCENTS : ALL_ACCENTS;
  const effectiveTheme: CardTheme =
    theme === "photo" && (!hasCover || coverBroken) ? "paper" : theme;

  // Detect clipboard image copy support on mount
  useEffect(() => {
    setCanCopyImage(
      typeof navigator !== "undefined" &&
        typeof navigator.clipboard?.write === "function" &&
        typeof ClipboardItem !== "undefined"
    );
  }, []);

  // Reset transient state when opened with a new quote
  useEffect(() => {
    if (!isOpen) return;
    setAvatarBroken(false);
    setCoverBroken(false);
    setCopiedImage(false);
    setCopiedText(false);
    setCopiedLink(false);
    setErrorMsg(null);
    setPublicEnabled(Boolean(context.isPublic));
  }, [isOpen, quote, context.isPublic]);

  // Reset default theme when opening or switching pieces
  useEffect(() => {
    if (!isOpen) return;
    setTheme(hasCover ? "photo" : "paper");
  }, [isOpen, context.pieceId, hasCover]);

  // Recalculate starting font size when the quote or aspect ratio changes
  useEffect(() => {
    if (!isOpen) return;
    setFontSize(initialFontSize(quote, ratio));
  }, [isOpen, quote, ratio]);

  // Keep Poster theme on high-contrast colors only
  const selectTheme = (next: CardTheme) => {
    setTheme(next);
    if (
      next === "poster" &&
      !POSTER_ACCENTS.some((swatch) => swatch.hex === accent)
    ) {
      setAccent(POSTER_ACCENTS[0].hex);
    }
  };

  // Scale preview smoothly to fit the modal stage
  useLayoutEffect(() => {
    if (!isOpen) return;
    const stage = previewStageRef.current;
    if (!stage) return;
    const measure = () => {
      if (stage.clientWidth > 0) {
        setPreviewScale(stage.clientWidth / dims.width);
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(stage);
    return () => ro.disconnect();
  }, [isOpen, dims.width]);

  // Shrink font size if a long/multi-line quote overflows the quote box
  useLayoutEffect(() => {
    if (!isOpen) return;
    const box = quoteBoxRef.current;
    const textEl = quoteTextRef.current;
    if (!box || !textEl) return;
    const style = getComputedStyle(box);
    const innerHeight =
      box.clientHeight -
      parseFloat(style.paddingTop) -
      parseFloat(style.paddingBottom);
    if (
      innerHeight > 0 &&
      textEl.scrollHeight > innerHeight + 1 &&
      fontSize > 11
    ) {
      setFontSize((prev) => Math.max(11, prev - 2));
    }
  }, [isOpen, quote, ratio, fontSize]);

  // Pre-render the PNG in the background whenever visual options settle,
  // so Save / Copy fire straight inside the tap gesture (required on iOS).
  const prepareImage = useCallback(async () => {
    const node = captureRef.current;
    if (!isOpen || !node) return;
    const seq = ++renderSeq.current;
    setRenderState("preparing");
    setErrorMsg(null);
    try {
      await assetsLoaded(node);
      if (seq !== renderSeq.current) return;
      const blob = await domToBlob(node, {
        type: "image/png",
        scale: EXPORT_SCALE,
        backgroundColor:
          effectiveTheme === "photo"
            ? "#000000"
            : effectiveTheme === "poster"
              ? accent
              : "#FFFFFF",
      });
      if (seq !== renderSeq.current) return;
      blobRef.current = blob;
      setRenderState("ready");
    } catch {
      if (seq !== renderSeq.current) return;
      blobRef.current = null;
      setRenderState("failed");
    }
  }, [isOpen, effectiveTheme, accent]);

  useEffect(() => {
    if (!isOpen) return;
    // Wait one frame after font-size fit settles before capturing
    const id = window.requestAnimationFrame(() => {
      void prepareImage();
    });
    return () => window.cancelAnimationFrame(id);
  }, [
    isOpen,
    quote,
    effectiveTheme,
    accent,
    ratio,
    fontSize,
    avatarBroken,
    coverBroken,
    prepareImage,
  ]);

  const handleSave = async () => {
    if (renderState === "failed") {
      void prepareImage();
      return;
    }
    const blob = blobRef.current;
    if (renderState !== "ready" || !blob) return;
    setErrorMsg(null);
    try {
      await saveImage(
        blob,
        quoteFileName(context.authorName, context.pieceTitle)
      );
    } catch {
      setErrorMsg("Couldn’t save the image. Try again.");
    }
  };

  const handleCopyImage = async () => {
    const blob = blobRef.current;
    if (renderState !== "ready" || !blob) return;
    setErrorMsg(null);
    try {
      await navigator.clipboard.write([
        new ClipboardItem({ "image/png": blob }),
      ]);
      setCopiedImage(true);
      window.setTimeout(() => setCopiedImage(false), 2000);
    } catch {
      setErrorMsg("Couldn’t copy image — try Save image instead.");
    }
  };

  const handleCopyText = async () => {
    const attribution = [context.authorName, context.pieceTitle || undefined]
      .filter(Boolean)
      .join(", ");
    const plain = `${formatQuoteText(quote)} — ${attribution}`;
    try {
      await navigator.clipboard.writeText(plain);
      setCopiedText(true);
      window.setTimeout(() => setCopiedText(false), 2000);
    } catch {
      setErrorMsg("Couldn’t copy text.");
    }
  };

  const validLinkRange =
    range &&
    range.start >= 0 &&
    range.end > range.start &&
    range.end - range.start <= MAX_QUOTE_LINK_CHARS
      ? range
      : null;

  const handleCopyQuoteLink = async () => {
    if (!validLinkRange) return;
    setErrorMsg(null);
    const url = buildQuoteShareUrl(window.location.origin, context.pieceId, {
      start: validLinkRange.start,
      end: validLinkRange.end,
      theme: effectiveTheme,
      accent,
    });
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2400);
    } catch {
      setErrorMsg("Couldn’t copy link.");
    }
  };

  const handleEnablePublicLink = async () => {
    if (enablingPublic) return;
    setEnablingPublic(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/pieces/${context.pieceId}/shares`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ shareType: "PUBLIC" }),
      });
      if (res.ok) {
        setPublicEnabled(true);
        onPublicEnabled?.();
      } else {
        const data = await res.json().catch(() => null);
        if (data?.error === "Piece is already public") {
          setPublicEnabled(true);
          onPublicEnabled?.();
        } else {
          setErrorMsg(data?.error || "Couldn’t enable public link.");
        }
      }
    } catch {
      setErrorMsg("Couldn’t enable public link.");
    } finally {
      setEnablingPublic(false);
    }
  };

  const pillStyle = (active: boolean): CSSProperties => ({
    padding: "6px 12px",
    border: "2px solid #000000",
    backgroundColor: active ? "#000000" : "#FFFFFF",
    color: active ? "#FFFFFF" : "#000000",
    fontFamily: "var(--font-dm-sans), sans-serif",
    fontSize: "12px",
    fontWeight: active ? 700 : 400,
    cursor: "pointer",
    lineHeight: 1.2,
  });

  // Preview frame width shrinks slightly for tall 9:16 stories so it fits comfortably in the modal
  const previewMaxWidth = ratio === "story" ? 236 : 304;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Quote card" size="lg">
      <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
        {/* Live scaled preview */}
        <div
          style={{
            display: "flex",
            justifyContent: "center",
            padding: "20px 16px",
            backgroundColor: "#F5F5F5",
            border: "1px solid #E6E6E6",
          }}
        >
          <div
            style={{
              width: `min(100%, ${previewMaxWidth}px)`,
              border: "2px solid #000000",
              boxShadow: "6px 6px 0px 0px #000000",
              backgroundColor: "#FFFFFF",
            }}
          >
            <div
              ref={previewStageRef}
              style={{
                position: "relative",
                width: "100%",
                aspectRatio: `${dims.width} / ${dims.height}`,
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  position: "absolute",
                  top: 0,
                  left: 0,
                  width: dims.width,
                  height: dims.height,
                  transform: `scale(${previewScale})`,
                  transformOrigin: "top left",
                }}
              >
                <QuoteCardArtwork
                  quote={quote}
                  context={context}
                  theme={effectiveTheme}
                  accent={accent}
                  ratio={ratio}
                  fontSize={fontSize}
                  avatarBroken={avatarBroken}
                  onAvatarError={() => setAvatarBroken(true)}
                  coverBroken={coverBroken}
                  onCoverError={() => setCoverBroken(true)}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Controls: Theme + Size + Accent swatches */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "12px",
          }}
        >
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "12px",
            }}
          >
            {/* Theme pills */}
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              {hasCover && !coverBroken && (
                <button
                  type="button"
                  onClick={() => selectTheme("photo")}
                  style={pillStyle(effectiveTheme === "photo")}
                >
                  Cover
                </button>
              )}
              <button
                type="button"
                onClick={() => selectTheme("paper")}
                style={pillStyle(effectiveTheme === "paper")}
              >
                Paper
              </button>
              <button
                type="button"
                onClick={() => selectTheme("poster")}
                style={pillStyle(effectiveTheme === "poster")}
              >
                Poster
              </button>
            </div>

            {/* Aspect ratio pills */}
            <div style={{ display: "flex", gap: "8px" }}>
              <button
                type="button"
                onClick={() => setRatio("card")}
                style={pillStyle(ratio === "card")}
              >
                4:5 Card
              </button>
              <button
                type="button"
                onClick={() => setRatio("story")}
                style={pillStyle(ratio === "story")}
              >
                9:16 Story
              </button>
            </div>
          </div>

          {/* Color swatches */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              flexWrap: "wrap",
            }}
          >
            <span
              style={{
                fontFamily: "var(--font-dm-sans), sans-serif",
                fontSize: "11px",
                fontWeight: 700,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                color: "#808080",
                marginRight: "4px",
              }}
            >
              Accent
            </span>
            {palette.map((swatch) => {
              const selected = accent === swatch.hex;
              return (
                <button
                  key={swatch.hex}
                  type="button"
                  aria-label={swatch.name}
                  aria-pressed={selected}
                  onClick={() => setAccent(swatch.hex)}
                  style={{
                    width: 28,
                    height: 28,
                    padding: 0,
                    backgroundColor: swatch.hex,
                    border: "2px solid #000000",
                    boxShadow: selected ? "3px 3px 0px 0px #000000" : "none",
                    transform: selected ? "translate(-1px, -1px)" : "none",
                    cursor: "pointer",
                  }}
                />
              );
            })}
          </div>
        </div>

        {/* Clickable quote link (shows this card as the text-message preview) */}
        {validLinkRange && (publicEnabled || context.isAuthor) && (
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "12px",
              padding: "12px 14px",
              backgroundColor: "#F5F5F5",
              border: "2px solid #000000",
            }}
          >
            <div style={{ flex: 1, minWidth: 180 }}>
              <div
                style={{
                  fontFamily: "var(--font-dm-sans), sans-serif",
                  fontSize: "12px",
                  fontWeight: 700,
                  color: "#000000",
                  lineHeight: 1.3,
                }}
              >
                {publicEnabled
                  ? "Text as a link"
                  : "Want to text this as a link?"}
              </div>
              <div
                style={{
                  fontFamily: "var(--font-dm-sans), sans-serif",
                  fontSize: "11px",
                  fontWeight: 300,
                  color: "#808080",
                  lineHeight: 1.4,
                  marginTop: "2px",
                }}
              >
                {publicEnabled
                  ? "Preview shows this quote card and jumps straight to the line."
                  : "Turn on this piece’s public link so anyone you text can read it."}
              </div>
            </div>

            {publicEnabled ? (
              <button
                type="button"
                onClick={handleCopyQuoteLink}
                style={{
                  padding: "7px 14px",
                  border: "2px solid #000000",
                  backgroundColor: copiedLink ? "#EECF01" : "#FFFFFF",
                  boxShadow: "4px 4px 0px 0px #000000",
                  fontFamily: "var(--font-dm-sans), sans-serif",
                  fontSize: "12px",
                  fontWeight: 700,
                  color: "#000000",
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                }}
              >
                {copiedLink ? "Link copied!" : "Copy quote link"}
              </button>
            ) : (
              <button
                type="button"
                disabled={enablingPublic}
                onClick={handleEnablePublicLink}
                style={{
                  padding: "7px 14px",
                  border: "2px solid #000000",
                  backgroundColor: "#FFFFFF",
                  boxShadow: "4px 4px 0px 0px #000000",
                  fontFamily: "var(--font-dm-sans), sans-serif",
                  fontSize: "12px",
                  fontWeight: 700,
                  color: enablingPublic ? "#9C9C9C" : "#000000",
                  cursor: enablingPublic ? "default" : "pointer",
                  whiteSpace: "nowrap",
                }}
              >
                {enablingPublic ? "Enabling…" : "Enable public link"}
              </button>
            )}
          </div>
        )}

        {/* Actions */}
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px",
            paddingTop: "8px",
            borderTop: "1px solid #E6E6E6",
          }}
        >
          <button
            type="button"
            onClick={handleCopyText}
            style={{
              background: "none",
              border: "none",
              padding: "4px 0",
              cursor: "pointer",
              fontFamily: "var(--font-dm-sans), sans-serif",
              fontSize: "13px",
              fontWeight: 400,
              color: "#808080",
              textDecoration: "underline",
              textUnderlineOffset: "3px",
            }}
          >
            {copiedText ? "Copied quote text" : "Copy text"}
          </button>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "12px",
              flexWrap: "wrap",
            }}
          >
            {canCopyImage && (
              <SecondaryButton
                type="button"
                size="sm"
                disabled={renderState !== "ready"}
                onClick={handleCopyImage}
              >
                {copiedImage ? "Copied!" : "Copy image"}
              </SecondaryButton>
            )}
            <PrimaryButton
              type="button"
              size="sm"
              disabled={renderState === "preparing"}
              onClick={handleSave}
            >
              {renderState === "preparing"
                ? "Preparing…"
                : renderState === "failed"
                  ? "Try again"
                  : "Save image"}
            </PrimaryButton>
          </div>
        </div>

        {errorMsg && (
          <p
            style={{
              margin: 0,
              fontFamily: "var(--font-dm-sans), sans-serif",
              fontSize: "12px",
              color: "#DC2626",
            }}
          >
            {errorMsg}
          </p>
        )}
      </div>

      {/* Off-screen unscaled card used for crisp 3x PNG export and overflow measurement */}
      <div
        aria-hidden="true"
        style={{
          position: "fixed",
          top: 0,
          left: -10000,
          pointerEvents: "none",
        }}
      >
        <div
          ref={captureRef}
          style={{ width: dims.width, height: dims.height }}
        >
          <QuoteCardArtwork
            quote={quote}
            context={context}
            theme={effectiveTheme}
            accent={accent}
            ratio={ratio}
            fontSize={fontSize}
            quoteBoxRef={quoteBoxRef}
            quoteTextRef={quoteTextRef}
            avatarBroken={avatarBroken}
            onAvatarError={() => setAvatarBroken(true)}
            coverBroken={coverBroken}
            onCoverError={() => setCoverBroken(true)}
          />
        </div>
      </div>
    </Modal>
  );
}
