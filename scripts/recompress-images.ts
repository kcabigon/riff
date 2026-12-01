import { PrismaClient } from "@prisma/client";
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";
import fs from "fs";
import os from "os";
import path from "path";
import { extractImageNames } from "@/lib/image-urls";
import { IMAGE_MAX_DIMENSION } from "@/lib/compress-image";

/**
 * One-time cleanup of the "images" Storage bucket, for images uploaded before
 * uploads were compressed (#340) and unused files were deleted (#342).
 *
 * - Shrinks every image still in use to the same limits uploads use now
 *   (avatars 512px, banners 2400px, everything else 2000px; JPEG quality 85),
 *   saving it over the same file name, so no link changes.
 * - With --delete-orphans, also deletes files nothing links to.
 *
 * Dry run by default: prints what it would do and the expected savings.
 * Every file it changes or deletes is first saved to a backup folder outside
 * the repo (~/riff-image-backups/<project>-<time>/), so it can be restored.
 *
 * Run with:
 *   npm run images:recompress:dev                  # dry run, dev/staging
 *   npm run images:recompress:dev -- --apply       # do it
 *   npm run images:recompress:dev -- --apply --delete-orphans
 * Production: same with :prod (needs .env.production).
 */

const APPLY = process.argv.includes("--apply");
const DELETE_ORPHANS = process.argv.includes("--delete-orphans");

const BUCKET = "images";
const JPEG_QUALITY = 85;
// Already-small files within the size limit are left alone.
const SKIP_BELOW_BYTES = 300 * 1024;
// A re-save must save at least this much to be worth replacing the original.
const MIN_SAVING = 0.1;
const CACHE_SECONDS = String(60 * 60 * 24 * 365);

const prisma = new PrismaClient();
const supabaseUrl = process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!supabaseUrl || !serviceKey) {
  console.error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}
const storage = createClient(supabaseUrl, serviceKey).storage.from(BUCKET);

interface StoredImage {
  name: string;
  size: number;
  type: string;
  createdAt: number;
}

// An orphan this new may be an upload whose form hasn't been saved yet.
const ORPHAN_MIN_AGE_MS = 60 * 60 * 1000;

const MB = (bytes: number) => `${(bytes / 1048576).toFixed(1)} MB`;

async function listBucket(): Promise<StoredImage[]> {
  const files: StoredImage[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await storage.list("", { limit: 1000, offset });
    if (error) throw error;
    for (const f of data) {
      if (!f.id) continue; // a folder; uploads are all at the bucket root
      files.push({
        name: f.name,
        size: Number(f.metadata?.size ?? 0),
        type: String(f.metadata?.mimetype ?? ""),
        createdAt: Date.parse(f.created_at ?? ""),
      });
    }
    if (data.length < 1000) break;
  }
  return files;
}

// Every image something links to, with the size limit for how it's used.
async function findReferences(): Promise<Map<string, number>> {
  const limits = new Map<string, number>();
  const use = (limit: number, ...sources: (string | null)[]) => {
    for (const name of extractImageNames(...sources)) {
      limits.set(name, Math.max(limits.get(name) ?? 0, limit));
    }
  };

  const [users, clubs, pieces, versions, riffs, comments] = await Promise.all([
    prisma.user.findMany({ select: { avatarUrl: true } }),
    prisma.club.findMany({ select: { bannerImage: true } }),
    prisma.piece.findMany({
      select: { coverImage: true, currentContent: true },
    }),
    prisma.pieceVersion.findMany({ select: { content: true } }),
    prisma.riff.findMany({ select: { prompt: true } }),
    prisma.comment.findMany({ select: { content: true } }),
  ]);

  users.forEach((u) => use(IMAGE_MAX_DIMENSION.avatar, u.avatarUrl));
  clubs.forEach((c) => use(IMAGE_MAX_DIMENSION.banner, c.bannerImage));
  pieces.forEach((p) =>
    use(IMAGE_MAX_DIMENSION.default, p.coverImage, p.currentContent)
  );
  versions.forEach((v) => use(IMAGE_MAX_DIMENSION.default, v.content));
  riffs.forEach((r) => use(IMAGE_MAX_DIMENSION.default, r.prompt));
  comments.forEach((c) => use(IMAGE_MAX_DIMENSION.default, c.content));
  return limits;
}

async function download(name: string): Promise<Buffer> {
  const { data, error } = await storage.download(name);
  if (error || !data) throw error ?? new Error("empty download");
  return Buffer.from(await data.arrayBuffer());
}

async function recompress(
  original: Buffer,
  type: string,
  maxDimension: number
): Promise<Buffer | null> {
  const image = sharp(original)
    .rotate() // apply the photo's orientation before metadata is dropped
    .resize({
      width: maxDimension,
      height: maxDimension,
      fit: "inside",
      withoutEnlargement: true,
    });

  if (type === "image/jpeg" || type === "image/jpg") {
    return image.jpeg({ quality: JPEG_QUALITY, mozjpeg: true }).toBuffer();
  }
  if (type === "image/png") {
    return image.png({ compressionLevel: 9, effort: 10 }).toBuffer();
  }
  if (type === "image/webp") {
    return image.webp({ quality: JPEG_QUALITY }).toBuffer();
  }
  return null; // GIFs (animation) and anything unexpected stay as they are
}

async function main() {
  console.info(`=== Recompress images (${APPLY ? "APPLY" : "dry run"}) ===`);
  console.info(`Project: ${new URL(supabaseUrl!).hostname}\n`);

  const [files, references] = await Promise.all([
    listBucket(),
    findReferences(),
  ]);
  const before = files.reduce((sum, f) => sum + f.size, 0);
  const orphans = files.filter(
    (f) =>
      !references.has(f.name) && Date.now() - f.createdAt > ORPHAN_MIN_AGE_MS
  );
  const inUse = files.filter((f) => references.has(f.name));
  console.info(`${files.length} files, ${MB(before)}`);
  console.info(`  in use: ${inUse.length}`);
  console.info(
    `  orphans: ${orphans.length} (${MB(orphans.reduce((s, f) => s + f.size, 0))})\n`
  );

  const backupDir = path.join(
    os.homedir(),
    "riff-image-backups",
    `${new URL(supabaseUrl!).hostname.split(".")[0]}-${new Date()
      .toISOString()
      .replace(/[:.]/g, "-")}`
  );
  const backup = (name: string, bytes: Buffer) => {
    fs.mkdirSync(backupDir, { recursive: true });
    fs.writeFileSync(path.join(backupDir, name), bytes);
  };

  let saved = 0;
  let changed = 0;
  let skipped = 0;
  const failed: string[] = [];

  for (const file of inUse) {
    const maxDimension = references.get(file.name)!;
    try {
      const original = await download(file.name);
      const { width = 0, height = 0 } = await sharp(original).metadata();
      const tooBig = Math.max(width, height) > maxDimension;
      if (!tooBig && file.size < SKIP_BELOW_BYTES) {
        skipped++;
        continue;
      }

      const smaller = await recompress(original, file.type, maxDimension);
      if (!smaller || smaller.length > file.size * (1 - MIN_SAVING)) {
        skipped++;
        continue;
      }

      if (APPLY) {
        backup(file.name, original);
        const { error } = await storage.upload(file.name, smaller, {
          upsert: true,
          contentType: file.type,
          cacheControl: CACHE_SECONDS,
        });
        if (error) throw error;
      }
      saved += file.size - smaller.length;
      changed++;
      console.info(
        `  ${file.name}  ${MB(file.size)} → ${MB(smaller.length)}  (${width}×${height}, max ${maxDimension}px)`
      );
    } catch (error) {
      failed.push(file.name);
      console.error(`  FAILED ${file.name}:`, error);
    }
  }

  let orphanBytes = 0;
  if (DELETE_ORPHANS && orphans.length > 0) {
    console.info(`\nOrphans to delete: ${orphans.length}`);
    for (const file of orphans) {
      try {
        if (APPLY) backup(file.name, await download(file.name));
        orphanBytes += file.size;
      } catch (error) {
        failed.push(file.name);
        console.error(`  FAILED backing up ${file.name}:`, error);
      }
    }
    if (APPLY) {
      const names = orphans
        .map((f) => f.name)
        .filter((name) => !failed.includes(name));
      for (let i = 0; i < names.length; i += 100) {
        const { error } = await storage.remove(names.slice(i, i + 100));
        if (error) throw error;
      }
    }
  }

  console.info(
    `\nRecompressed: ${changed}, left as is: ${skipped}, failed: ${failed.length}`
  );
  console.info(
    `Saved: ${MB(saved)} by recompressing${DELETE_ORPHANS ? `, ${MB(orphanBytes)} by deleting orphans` : ""}`
  );
  console.info(`Bucket: ${MB(before)} → ${MB(before - saved - orphanBytes)}`);
  if (APPLY && (changed > 0 || orphanBytes > 0)) {
    console.info(`Originals backed up to ${backupDir}`);
  }
  if (!APPLY)
    console.info("\nDry run — nothing changed. Add --apply to do it.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
