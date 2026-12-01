// Shrinks an image in the browser before it's uploaded, so Storage never holds
// a full-size camera photo. Nothing in Riff displays an image wider than about
// 1,000px (2,000px on a high-density screen), so the longest side is capped
// and the pixels are re-encoded. GIFs pass through untouched to keep their
// animation; PNGs stay PNGs so screenshots and transparency survive.

/** Longest side, in pixels, for each kind of image. */
export const IMAGE_MAX_DIMENSION = {
  /** Images inside a piece, and piece covers. */
  default: 2000,
  /** Club banners span the full page width. */
  banner: 2400,
  /** Avatars never show bigger than ~120px. */
  avatar: 512,
} as const;

const JPEG_QUALITY = 0.85;

// A JPEG already this small and within the size cap is left alone, so a
// re-encode never makes an image worse for no saving.
const SKIP_BELOW_BYTES = 300 * 1024;

export async function compressImage(
  file: Blob,
  type: string,
  maxDimension: number
): Promise<{ blob: Blob; type: string }> {
  if (type === "image/gif") return { blob: file, type };

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    // The browser can't decode it; upload the original rather than fail.
    return { blob: file, type };
  }

  const { width, height } = bitmap;
  const scale = Math.min(1, maxDimension / Math.max(width, height));
  const outType = type === "image/png" ? "image/png" : "image/jpeg";

  if (scale === 1 && outType === type && file.size < SKIP_BELOW_BYTES) {
    bitmap.close();
    return { blob: file, type };
  }

  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    return { blob: file, type };
  }

  if (outType === "image/jpeg") {
    // JPEG has no transparency; a transparent WebP would otherwise turn black.
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, outType, JPEG_QUALITY)
  );

  // Keep whichever is smaller: a small, already-optimized file can come out
  // bigger after a re-encode.
  if (!blob || (scale === 1 && blob.size >= file.size)) {
    return { blob: file, type };
  }
  return { blob, type: outType };
}
