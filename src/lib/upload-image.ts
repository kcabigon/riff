import { compressImage, IMAGE_MAX_DIMENSION } from "@/lib/compress-image";

const ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/gif",
  "image/webp",
]);

// Originals can be big phone photos: compression shrinks them well under the
// 10MB the server accepts. GIFs aren't compressed, so they must already fit.
export const MAX_ORIGINAL_SIZE = 25 * 1024 * 1024; // 25MB
const MAX_UPLOAD_SIZE = 10 * 1024 * 1024; // 10MB, matches /api/upload/image

// Every image uploaded to Riff lives in the public "images" bucket of a Supabase
// project (dev and production are different projects, so match the path, not
// one host). Anything else — Google Docs, other websites — isn't ours.
const RIFF_IMAGE_URL =
  /^https:\/\/[a-z0-9-]+\.supabase\.co\/storage\/v1\/object\/public\/images\//i;

export function isRiffImageUrl(src: string | null | undefined): boolean {
  return !!src && RIFF_IMAGE_URL.test(src);
}

// File names are random and never reused, so browsers and the CDN can keep a
// copy for a year.
const CACHE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

interface UploadImageOptions {
  /** Overrides the file's own type (e.g. a cropped canvas Blob). */
  contentType?: string;
  /** Longest side in pixels; see IMAGE_MAX_DIMENSION. */
  maxDimension?: number;
}

// Shrinks the image in the browser, then uploads it directly to Supabase
// Storage via a server-issued signed URL, bypassing Vercel's 4.5MB serverless
// body limit.
export async function uploadImage(
  file: File | Blob,
  {
    contentType,
    maxDimension = IMAGE_MAX_DIMENSION.default,
  }: UploadImageOptions = {}
): Promise<string> {
  const originalType = contentType ?? file.type;

  if (!ALLOWED_TYPES.has(originalType)) {
    throw new Error(
      "Invalid file type. Only JPEG, PNG, GIF, and WebP are allowed"
    );
  }

  if (file.size > MAX_ORIGINAL_SIZE) {
    throw new Error("File too large — max 25MB");
  }

  const { blob, type } = await compressImage(file, originalType, maxDimension);
  const size = blob.size;

  if (size > MAX_UPLOAD_SIZE) {
    throw new Error(
      type === "image/gif"
        ? "GIF too large — max 10MB"
        : "Image too large even after compressing — max 10MB"
    );
  }

  // Step 1: get a signed upload URL from the server (no file bytes sent)
  const res = await fetch("/api/upload/image", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ contentType: type, size }),
  });

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(
      (data as { error?: string }).error ?? "Failed to get upload URL"
    );
  }

  const { signedUrl, publicUrl } = (await res.json()) as {
    signedUrl: string;
    publicUrl: string;
  };

  // Step 2: upload the file directly to Supabase — never touches Vercel
  const uploadRes = await fetch(signedUrl, {
    method: "PUT",
    headers: {
      "Content-Type": type,
      "Cache-Control": `max-age=${CACHE_MAX_AGE_SECONDS}`,
    },
    body: blob,
  });

  if (!uploadRes.ok) {
    throw new Error("Failed to upload image");
  }

  return publicUrl;
}
