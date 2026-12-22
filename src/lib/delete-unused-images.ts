import { logFailure } from "@/lib/log-failure";
import { after } from "next/server";
import { setTimeout as delay } from "node:timers/promises";
import { prisma } from "@/lib/prisma";
import { getSupabaseAdmin } from "@/lib/supabase";
import { extractImageNames } from "@/lib/image-urls";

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

  const has = names.map((name) => ({ contains: name }));

  const [users, clubs, pieces, versions, riffs, comments] = await Promise.all([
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
  ]);

  users.forEach((u) => markUsed(u.avatarUrl));
  clubs.forEach((c) => markUsed(c.bannerImage));
  pieces.forEach((p) => {
    markUsed(p.coverImage);
    markUsed(p.currentContent);
  });
  versions.forEach((v) => markUsed(v.content));
  riffs.forEach((r) => markUsed(r.prompt));
  comments.forEach((c) => markUsed(c.content));

  return used;
}

const RETRY_DELAYS_MS = [250, 1000];

async function deleteBatch(names: string[]): Promise<void> {
  let pending = names;
  for (let attempt = 0; ; attempt++) {
    try {
      // A writer may have reused an image since the last attempt.
      const used = await findStillUsed(pending);
      pending = pending.filter((name) => !used.has(name));
      if (pending.length === 0) return;

      const { error } = await getSupabaseAdmin()
        .storage.from("images")
        .remove(pending);
      if (!error) return;
      throw error;
    } catch (error) {
      if (attempt >= RETRY_DELAYS_MS.length) {
        logFailure("Unused image cleanup failed after retries", error);
        return;
      }
      await delay(RETRY_DELAYS_MS[attempt]);
    }
  }
}

async function deleteNow(names: string[]): Promise<void> {
  for (const batch of chunks(names)) await deleteBatch(batch);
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
