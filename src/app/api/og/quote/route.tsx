import { ImageResponse } from "next/og";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  formatQuoteText,
  normalizeQuoteAccent,
  normalizeQuoteTheme,
  parseQuoteRange,
} from "@/lib/quote-card";
import { extractQuoteFromHtml } from "@/lib/quote-card-server";

export const runtime = "nodejs";

const WIDTH = 1080;
const HEIGHT = 1200;

// Satori needs TTF/OTF font buffers; requesting Google Fonts with a legacy UA
// returns direct .ttf URLs. Cached in module scope across warm invocations.
const TTF_UA =
  "Mozilla/5.0 (Macintosh; U; Intel Mac OS X 10_6_8; de-at) AppleWebKit/533.21.1 (KHTML, like Gecko) Version/5.0.5 Safari/533.21.1";

interface LoadedFont {
  name: string;
  data: ArrayBuffer;
  weight: 400 | 700;
  style: "normal" | "italic";
}

let cachedFonts: Promise<LoadedFont[]> | null = null;

async function fetchGoogleFont(
  familyQuery: string,
  name: string,
  weight: 400 | 700,
  style: "normal" | "italic"
): Promise<LoadedFont | null> {
  try {
    const cssRes = await fetch(
      `https://fonts.googleapis.com/css2?family=${familyQuery}&display=swap`,
      {
        headers: { "User-Agent": TTF_UA },
        signal: AbortSignal.timeout(4000),
      }
    );
    if (!cssRes.ok) return null;
    const css = await cssRes.text();
    const match = css.match(
      /src:\s*url\(([^)]+)\)\s*format\(['"]truetype['"]\)/i
    );
    const url = match?.[1]?.replace(/^['"]|['"]$/g, "");
    if (!url) return null;
    const fontRes = await fetch(url, { signal: AbortSignal.timeout(4000) });
    if (!fontRes.ok) return null;
    const data = await fontRes.arrayBuffer();
    return { name, data, weight, style };
  } catch {
    return null;
  }
}

function loadFonts(): Promise<LoadedFont[]> {
  if (!cachedFonts) {
    cachedFonts = Promise.all([
      fetchGoogleFont(
        "Playfair+Display:wght@400",
        "Playfair Display",
        400,
        "normal"
      ),
      fetchGoogleFont("DM+Sans:wght@700", "DM Sans", 700, "normal"),
    ]).then((list) => {
      const loaded = list.filter((f): f is LoadedFont => f !== null);
      // Don't poison warm instances if Google Fonts transiently failed
      if (loaded.length < 2) {
        cachedFonts = null;
      }
      return loaded;
    });
  }
  return cachedFonts;
}

function quoteFontSize(text: string): number {
  const len = text.length;
  const lineCount = text.split("\n").length;
  let size: number;
  if (len <= 60) size = 76;
  else if (len <= 115) size = 64;
  else if (len <= 185) size = 54;
  else if (len <= 265) size = 46;
  else if (len <= 340) size = 40;
  else size = 35;
  if (lineCount >= 8) return Math.min(size, 42);
  if (lineCount >= 6) return Math.min(size, 48);
  return size;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const pieceId = searchParams.get("pieceId");
  const range = parseQuoteRange(searchParams.get("s"), searchParams.get("e"));

  if (!pieceId || !range) {
    return NextResponse.json(
      { error: "Invalid quote parameters" },
      { status: 400 }
    );
  }

  // Strictly require an active PUBLIC share so private pieces can never leak
  const piece = await prisma.piece.findFirst({
    where: {
      id: pieceId,
      newShares: {
        some: { shareType: "PUBLIC", isPublic: true, isVisible: true },
      },
    },
    select: {
      id: true,
      currentContent: true,
      coverImage: true,
      riffs: {
        where: { submittedAt: { not: null } },
        orderBy: { submittedAt: "desc" },
        take: 1,
        select: {
          riff: {
            select: {
              volumeNumber: true,
              club: { select: { name: true } },
            },
          },
        },
      },
    },
  });

  if (!piece) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const rawQuote = extractQuoteFromHtml(
    piece.currentContent,
    range.start,
    range.end
  );
  if (!rawQuote) {
    return NextResponse.json({ error: "Quote not found" }, { status: 404 });
  }

  const requestedTheme = normalizeQuoteTheme(searchParams.get("t"));
  const theme =
    requestedTheme === "photo" && !piece.coverImage ? "paper" : requestedTheme;
  const accent = normalizeQuoteAccent(searchParams.get("c"), theme);

  const isPhoto = theme === "photo" && !!piece.coverImage;
  const isPoster = theme === "poster";

  const ink = isPhoto ? "#FFFFFF" : "#000000";
  const ruleColor = isPhoto ? "rgba(255, 255, 255, 0.35)" : "#000000";
  const quoteBarColor = isPoster ? "#000000" : accent;
  const background = isPhoto ? "#000000" : isPoster ? accent : "#FFFFFF";

  const clubName = piece.riffs[0]?.riff.club?.name ?? null;
  const volumeNumber = piece.riffs[0]?.riff.volumeNumber ?? null;
  const kickerParts: string[] = [];
  if (clubName) kickerParts.push(clubName);
  if (volumeNumber != null) kickerParts.push(`Vol. ${volumeNumber}`);
  const kicker = (
    kickerParts.length > 0 ? kickerParts.join(" · ") : "Riff"
  ).toUpperCase();

  const displayQuote = formatQuoteText(rawQuote);
  const fontSize = quoteFontSize(displayQuote);
  let lineOffset = 0;
  const quoteLines = displayQuote.split("\n").map((text) => {
    const id = `q-${lineOffset}`;
    lineOffset += text.length + 1;
    return { id, text };
  });
  const fonts = await loadFonts();

  return new ImageResponse(
    <div
      style={{
        width: WIDTH,
        height: HEIGHT,
        position: "relative",
        display: "flex",
        flexDirection: "column",
        background,
        color: ink,
        fontFamily: fonts.length > 0 ? "DM Sans" : "sans-serif",
        overflow: "hidden",
      }}
    >
      {/* Cover photo backdrop for Photo theme */}
      {isPhoto && piece.coverImage && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={piece.coverImage}
          alt=""
          width={WIDTH}
          height={HEIGHT}
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: WIDTH,
            height: HEIGHT,
            objectFit: "cover",
          }}
        />
      )}
      {isPhoto && (
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: WIDTH,
            height: HEIGHT,
            background:
              "linear-gradient(180deg, rgba(0,0,0,0.58) 0%, rgba(0,0,0,0.74) 55%, rgba(0,0,0,0.9) 100%)",
          }}
        />
      )}

      {/* Top accent bar on Paper & Photo themes */}
      {!isPoster && (
        <div
          style={{
            width: WIDTH,
            height: 20,
            background: accent,
            flexShrink: 0,
            display: "flex",
          }}
        />
      )}

      {/* Inner editorial frame — omits the bottom title/author footer because
          iMessage & social link previews render their own title + domain bar
          directly underneath, letting the quote stay big and sharp */}
      <div
        style={{
          position: "relative",
          flex: 1,
          display: "flex",
          flexDirection: "column",
          padding: "54px 72px 72px",
        }}
      >
        {/* Header kicker + RiffMark */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            paddingBottom: 28,
            borderBottom: `4px solid ${ruleColor}`,
          }}
        >
          <div
            style={{
              fontSize: 24,
              fontWeight: 700,
              letterSpacing: "0.14em",
              color: ink,
            }}
          >
            {kicker}
          </div>
          <svg width="46" height="43" viewBox="0 0 30 28" fill="none">
            <rect x="0.5" y="1.25" width="24.25" height="5.25" fill="#000000" />
            <rect x="1.5" y="0.25" width="24.25" height="5.25" fill="#01EFFC" />
            <rect x="0.5" y="8.25" width="28.5" height="5.25" fill="#000000" />
            <rect x="1.5" y="7.25" width="28.5" height="5.25" fill="#C01582" />
            <rect
              x="0.5"
              y="15.25"
              width="21.25"
              height="5.25"
              fill="#000000"
            />
            <rect
              x="1.5"
              y="14.25"
              width="21.25"
              height="5.25"
              fill="#EECF01"
            />
            <rect
              x="0.25"
              y="22.25"
              width="10.65"
              height="5.25"
              fill="#000000"
            />
            <rect
              x="1.25"
              y="21.25"
              width="10.65"
              height="5.25"
              fill="#EECF01"
            />
            <rect
              x="14.25"
              y="22.25"
              width="11.75"
              height="5.25"
              fill="#000000"
            />
            <rect
              x="15.25"
              y="21.25"
              width="11.75"
              height="5.25"
              fill="#01EFFC"
            />
          </svg>
        </div>

        {/* Quote body */}
        <div
          style={{
            flex: 1,
            display: "flex",
            alignItems: "center",
            padding: "40px 0 12px",
          }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              paddingLeft: 38,
              borderLeft: `10px solid ${quoteBarColor}`,
              fontFamily:
                fonts.length > 0 ? "Playfair Display" : "Georgia, serif",
              fontSize,
              fontWeight: 400,
              lineHeight: 1.36,
              color: ink,
            }}
          >
            {quoteLines.map((line) =>
              line.text === "" ? (
                <div
                  key={line.id}
                  style={{
                    display: "flex",
                    height: Math.round(fontSize * 0.55),
                  }}
                />
              ) : (
                <div key={line.id} style={{ display: "flex" }}>
                  {line.text}
                </div>
              )
            )}
          </div>
        </div>
      </div>
    </div>,
    {
      width: WIDTH,
      height: HEIGHT,
      fonts: fonts.length > 0 ? fonts : undefined,
      headers: {
        "Cache-Control":
          "public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400",
      },
    }
  );
}
