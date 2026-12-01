// Draws a Wrapped slide as a 1080×1920 story image (Instagram's size) and
// hands it to the phone's share sheet, or downloads it on desktop. Drawn on a
// canvas in the browser, with the fonts the page already loaded.

export interface ShareCardContent {
  eyebrow: string; // small line above the stat
  big: string; // the stat or quote
  caption?: string; // a line under it
  quote?: boolean; // set the big text as a quote, smaller
  // A piece's cover, drawn 4:5 above the text the way the app shows covers:
  // darkened, with the title centered in white
  cover?: { image: string | null; title: string };
  accent: string; // the slide's palette color: label chip and shadows
  backdrop: string | null; // the club banner, drawn very dark behind it all
}

const INK = "#FFFFFF";
// Text on the accent chip: white on the two dark accents, black otherwise
const chipInk = (accent: string) =>
  accent === "#C01582" || accent === "#955CB5" ? "#FFFFFF" : "#000000";

const W = 1080;
const H = 1920;
const PAD = 96;

function fontFamily(variable: string, fallback: string): string {
  const value = getComputedStyle(document.body)
    .getPropertyValue(variable)
    .trim();
  return value || fallback;
}

// Splits text into lines that fit maxWidth at the current ctx.font
function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number) {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

// Largest size (from the list) at which the text fits in maxLines
function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  family: string,
  sizes: number[],
  maxWidth: number,
  maxLines: number
) {
  for (const size of sizes) {
    ctx.font = `400 ${size}px ${family}`;
    const lines = wrap(ctx, text, maxWidth);
    if (lines.length <= maxLines) return { size, lines };
  }
  const size = sizes[sizes.length - 1];
  ctx.font = `400 ${size}px ${family}`;
  const lines = wrap(ctx, text, maxWidth).slice(0, maxLines);
  lines[maxLines - 1] = `${lines[maxLines - 1].replace(/[\s.,;:]+$/, "")}…`;
  return { size, lines };
}

// Loads an image the canvas may export (Supabase serves public images with
// open CORS). Resolves null if it can't, so the card falls back to text only.
function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new window.Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

// Draws img into the box like object-fit: cover
function drawCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const sw = w / scale;
  const sh = h / scale;
  ctx.drawImage(
    img,
    (img.naturalWidth - sw) / 2,
    (img.naturalHeight - sh) / 2,
    sw,
    sh,
    x,
    y,
    w,
    h
  );
}

export async function renderShareCard(
  content: ShareCardContent,
  clubName: string,
  year: number
): Promise<Blob | null> {
  await document.fonts.ready;
  const serif = fontFamily("--font-dm-serif-text", "Georgia, serif");
  const sans = fontFamily("--font-dm-sans", "Helvetica, Arial, sans-serif");
  const wordmark = fontFamily("--font-playfair", "Georgia, serif");

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  // Black, then the club banner very dark over it
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, W, H);
  const banner = content.backdrop ? await loadImage(content.backdrop) : null;
  if (banner) {
    drawCover(ctx, banner, 0, 0, W, H);
    ctx.fillStyle = "rgba(0,0,0,0.8)";
    ctx.fillRect(0, 0, W, H);
  }
  ctx.fillStyle = INK;
  ctx.textBaseline = "alphabetic";

  // Header: club and year
  ctx.font = `700 40px ${sans}`;
  ctx.fillText(clubName.toUpperCase(), PAD, PAD + 40);
  ctx.font = `300 40px ${sans}`;
  ctx.fillText(`${year} Wrapped`, PAD, PAD + 96);
  ctx.fillRect(PAD, PAD + 136, W - PAD * 2, 4);

  // Cover, if there is one: 4:5 with a black border and hard shadow
  let top = PAD + 160;
  const hasCover = Boolean(content.cover);
  if (content.cover) {
    const cw = 560;
    const ch = 700;
    const cx = PAD;
    const cy = PAD + 200;
    ctx.fillStyle = content.accent;
    ctx.fillRect(cx + 16, cy + 16, cw, ch);
    const img = content.cover.image
      ? await loadImage(content.cover.image)
      : null;
    if (img) {
      drawCover(ctx, img, cx, cy, cw, ch);
    } else {
      ctx.fillStyle = "#E6E6E6";
      ctx.fillRect(cx, cy, cw, ch);
    }
    // the app's 50% overlay and centered white title
    ctx.fillStyle = "rgba(0,0,0,0.5)";
    ctx.fillRect(cx, cy, cw, ch);
    const title = fitText(
      ctx,
      content.cover.title,
      serif,
      [64, 56, 48, 40],
      cw - 96,
      5
    );
    ctx.font = `400 ${title.size}px ${serif}`;
    ctx.fillStyle = "#FFFFFF";
    ctx.textAlign = "center";
    const lineH = title.size * 1.3;
    let ty = cy + ch / 2 - (title.lines.length * lineH) / 2 + title.size;
    title.lines.forEach((line) => {
      ctx.fillText(line, cx + cw / 2, ty);
      ty += lineH;
    });
    ctx.textAlign = "left";
    ctx.strokeStyle = "#000000";
    ctx.lineWidth = 4;
    ctx.strokeRect(cx + 2, cy + 2, cw - 4, ch - 4);
    ctx.fillStyle = INK;
    top = cy + ch + 40;
  }

  // Body, vertically centred between header (or cover) and footer
  const maxWidth = W - PAD * 2;
  ctx.font = `300 52px ${sans}`;
  const eyebrowLines = wrap(ctx, content.eyebrow, maxWidth);
  const big = fitText(
    ctx,
    content.quote ? `“${content.big}”` : content.big,
    serif,
    content.quote
      ? [88, 76, 64, 56]
      : hasCover
        ? [160, 130, 110, 90, 72]
        : [260, 220, 180, 140, 110, 90],
    maxWidth,
    content.quote ? 9 : 3
  );
  ctx.font = `300 52px ${sans}`;
  const captionLines = content.caption
    ? wrap(ctx, content.caption, maxWidth)
    : [];

  const eyebrowH = eyebrowLines.length * 68;
  const bigLine = big.size * 1.08;
  const bigH = big.lines.length * bigLine;
  const captionH = captionLines.length * 68;
  const gap = 48;
  const total = eyebrowH + gap + bigH + (captionH ? gap + captionH : 0);
  const bottom = H - 360;
  let y = top + Math.max(0, (bottom - top - total) / 2);

  // The eyebrow sits on an accent chip, like the slide's label
  ctx.font = `300 52px ${sans}`;
  eyebrowLines.forEach((line) => {
    y += 68;
    const chipW = ctx.measureText(line).width + 32;
    ctx.fillStyle = content.accent;
    ctx.fillRect(PAD - 16, y - 62, chipW, 64);
    ctx.fillStyle = chipInk(content.accent);
    ctx.fillText(line, PAD, y - 14);
    ctx.fillStyle = INK;
  });
  y += gap;
  ctx.font = `400 ${big.size}px ${serif}`;
  big.lines.forEach((line) => {
    y += bigLine;
    ctx.fillText(line, PAD, y - big.size * 0.18);
  });
  if (captionLines.length) {
    y += gap;
    ctx.font = `300 52px ${sans}`;
    captionLines.forEach((line) => {
      y += 68;
      ctx.fillText(line, PAD, y - 14);
    });
  }

  // Footer: a Neo-Brutalist white tag with the wordmark and an accent shadow
  const tagW = 420;
  const tagH = 140;
  const tagX = PAD;
  const tagY = H - PAD - tagH;
  ctx.fillStyle = content.accent;
  ctx.fillRect(tagX + 16, tagY + 16, tagW, tagH);
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(tagX, tagY, tagW, tagH);
  ctx.strokeStyle = "#000000";
  ctx.lineWidth = 6;
  ctx.strokeRect(tagX + 3, tagY + 3, tagW - 6, tagH - 6);
  ctx.fillStyle = "#000000";
  ctx.font = `700 76px ${wordmark}`;
  ctx.fillText("Riff", tagX + 40, tagY + 96);
  ctx.font = `300 32px ${sans}`;
  ctx.fillText("letsriff.app", tagX + 210, tagY + 88);

  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}

// Opens the share sheet where the browser can share files (phones), and
// downloads the image everywhere else
export async function shareCard(blob: Blob, fileName: string): Promise<void> {
  const file = new File([blob], fileName, { type: "image/png" });
  if (
    typeof navigator.canShare === "function" &&
    navigator.canShare({ files: [file] })
  ) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (err) {
      // Closing the share sheet isn't an error worth a download
      if (err instanceof DOMException && err.name === "AbortError") return;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
