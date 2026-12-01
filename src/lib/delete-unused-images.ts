import { after } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSupabaseAdmin } from "@/lib/supabase";

// Images live in the public "images" bucket under random UUID file names, so
// a file name alone identifies one image wherever its URL is stored.
const IMAGE_URL =
  /https:\/\/[a-z0-9-]+\.supabase\.co\/storage\/v1\/object\/public\/images\/([A-Za-z0-9._-]+)/gi;

/** File names of every Riff image linked from the given strings (URLs or HTML). */
export function extractImageNames(
  ...sources: (string | null | undefined)[]
): string[] {
  const names = new Set<string>();
  for (const source of sources) {
    if (!source) continue;
    for (const match of source.matchAll(IMAGE_URL)) names.add(match[1]);
  }
  return [...names];
}

// Batches keep each `OR` list short.
const CHUNK = 50;

function chunks<T>(items: T[]): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += CHUNK) {
    out.push(items.slice(i, i + CHUNK));
  }
  return out;
}

// Returns the subset of `names` that some row still links to. Every column
// that can hold a Riff image URL is checked, so an image copy-pasted into
// another piece, chosen as a cover, or frozen in a submitted version is kept.
async function findStillUsed(names: string[]): Promise<Set<string>> {
  const used = new Set<string>();
  const markUsed = (value: string | null) => {
    if (!value) return;
    for (const name of names) if (value.includes(name)) used.add(name);
  };

  for (const batch of chunks(names)) {
    const has = batch.map((name) => ({ contains: name }));

    const [users, clubs, pieces, versions, riffs, comments] = await Promise.all(
      [
        prisma.user.findMany({
          where: { OR: has.map((c) => ({ avatarUrl: c })) },
          select: { avatarUrl: true },
        }),
        prisma.club.findMany({
          where: { OR: has.map((c) => ({ bannerImage: c })) },
          select: { bannerImage: true },
        }),
        prisma.piece.findMany({
          where: {
            OR: [
              ...has.map((c) => ({ coverImage: c })),
              ...has.map((c) => ({ currentContent: c })),
            ],
          },
          select: { coverImage: true, currentContent: true },
        }),
        prisma.pieceVersion.findMany({
          where: { OR: has.map((c) => ({ content: c })) },
          select: { content: true },
        }),
        prisma.riff.findMany({
          where: { OR: has.map((c) => ({ prompt: c })) },
          select: { prompt: true },
        }),
        prisma.comment.findMany({
          where: { OR: has.map((c) => ({ content: c })) },
          select: { content: true },
        }),
      ]
    );

    users.forEach((u) => markUsed(u.avatarUrl));
    clubs.forEach((c) => markUsed(c.bannerImage));
    pieces.forEach((p) => {
      markUsed(p.coverImage);
      markUsed(p.currentContent);
    });
    versions.forEach((v) => markUsed(v.content));
    riffs.forEach((r) => markUsed(r.prompt));
    comments.forEach((c) => markUsed(c.content));
  }

  return used;
}

async function deleteNow(names: string[]): Promise<void> {
  if (names.length === 0) return;
  try {
    const used = await findStillUsed(names);
    const unused = names.filter((name) => !used.has(name));
    if (unused.length === 0) return;

    const { error } = await getSupabaseAdmin()
      .storage.from("images")
      .remove(unused);
    if (error) console.error("Failed to delete unused images:", error);
  } catch (error) {
    // Cleanup is best-effort: a failure leaves an orphan, never breaks the
    // action that triggered it.
    console.error("Error deleting unused images:", error);
  }
}

/**
 * Deletes the given images from Storage once nothing in the database links to
 * them any more. Call it AFTER the write that stopped using them. Runs after
 * the response is sent, so it never slows down or fails the request.
 *
 * Accepts image URLs or any text containing them (piece HTML, riff prompts).
 */
export function deleteImagesIfUnused(
  ...sources: (string | null | undefined)[]
): void {
  const names = extractImageNames(...sources);
  if (names.length === 0) return;
  after(() => deleteNow(names));
}
