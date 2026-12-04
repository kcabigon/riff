// Photos for the Annual Review, kept in the writer's browser. Each picked
// photo is shrunk, dated (so it can be filed under its month) and stored in
// the browser's own database; nothing is uploaded until the writer keeps the
// review in Riff.

import { compressImage } from "@/lib/compress-image";

// Longest side of a stored photo: plenty for a phone screen and the card
const STORED_MAX_DIMENSION = 1600;
// A file whose "last changed" time is this close to now was just made by the
// photo picker, so that time says nothing about when the photo was taken
const JUST_CREATED_MS = 5 * 60 * 1000;

export interface ReviewPhoto {
  id: string;
  // 0–11, or -1 when the photo carries no usable date
  month: number;
}

// ── When a photo was taken ───────────────────────────────────────────────

// Reads the capture date a camera writes inside a JPEG ("2026:03:14 09:26:53")
// without loading a library for it. Returns null for anything it can't read.
function exifDate(buffer: ArrayBuffer): Date | null {
  const view = new DataView(buffer);
  if (view.byteLength < 4 || view.getUint16(0) !== 0xffd8) return null;
  let offset = 2;
  while (offset + 4 <= view.byteLength) {
    const marker = view.getUint16(offset);
    const size = view.getUint16(offset + 2);
    // APP1 holding "Exif\0\0"
    if (marker === 0xffe1 && view.getUint32(offset + 4) === 0x45786966) {
      return tiffDate(view, offset + 10);
    }
    if ((marker & 0xff00) !== 0xff00) return null;
    offset += 2 + size;
  }
  return null;
}

function tiffDate(view: DataView, tiff: number): Date | null {
  if (tiff + 8 > view.byteLength) return null;
  const little = view.getUint16(tiff) === 0x4949;
  const u16 = (at: number) => view.getUint16(at, little);
  const u32 = (at: number) => view.getUint32(at, little);
  const text = (at: number, length: number) => {
    let out = "";
    for (let i = 0; i < length && at + i < view.byteLength; i++) {
      const code = view.getUint8(at + i);
      if (code === 0) break;
      out += String.fromCharCode(code);
    }
    return out;
  };
  // An entry's value: a date string, stored elsewhere in the block
  const dateAt = (entry: number) =>
    parseExifDate(text(tiff + u32(entry + 8), 19));
  // Looks through one directory for a tag; entries are 12 bytes each
  const find = (dir: number, tag: number): number | null => {
    if (dir + 2 > view.byteLength) return null;
    const count = u16(dir);
    for (let i = 0; i < count; i++) {
      const entry = dir + 2 + i * 12;
      if (entry + 12 > view.byteLength) return null;
      if (u16(entry) === tag) return entry;
    }
    return null;
  };

  const first = tiff + u32(tiff + 4);
  // DateTimeOriginal lives in the Exif sub-directory (tag 0x8769 points at it)
  const exifPointer = find(first, 0x8769);
  if (exifPointer !== null) {
    const original = find(tiff + u32(exifPointer + 8), 0x9003);
    if (original !== null) {
      const date = dateAt(original);
      if (date) return date;
    }
  }
  // Otherwise the plain DateTime of the main directory
  const plain = find(first, 0x0132);
  return plain !== null ? dateAt(plain) : null;
}

function parseExifDate(value: string): Date | null {
  const match = /^(\d{4}):(\d{2}):(\d{2})/.exec(value);
  if (!match) return null;
  const date = new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3])
  );
  return Number.isNaN(date.getTime()) ? null : date;
}

/** When a picked photo was taken, as far as the file can say. */
export async function photoDate(file: File): Promise<Date | null> {
  try {
    // The date sits near the start of the file
    const head = await file.slice(0, 256 * 1024).arrayBuffer();
    const fromCamera = exifDate(head);
    if (fromCamera) return fromCamera;
  } catch {
    // Unreadable: fall through to the file's own date
  }
  if (Date.now() - file.lastModified > JUST_CREATED_MS) {
    return new Date(file.lastModified);
  }
  return null;
}

// ── Keeping photos in the browser ────────────────────────────────────────

const DB_NAME = "riff-annual-review";
const STORE = "photos";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function withStore<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const request = run(db.transaction(STORE, mode).objectStore(STORE));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

export const loadPhoto = (id: string) =>
  withStore<Blob | undefined>("readonly", (store) => store.get(id));

export const removePhoto = (id: string) =>
  withStore("readwrite", (store) => store.delete(id));

export const clearPhotos = () =>
  withStore("readwrite", (store) => store.clear());

/**
 * Takes in a picked photo: shrinks it, stores it in the browser, and files it
 * under the month it was taken if that falls in the year being reviewed.
 */
export async function addPhoto(file: File, year: number): Promise<ReviewPhoto> {
  // A file the browser can't show as a picture is turned away here, not
  // left as a broken square
  const picture = await createImageBitmap(file);
  picture.close();
  const taken = await photoDate(file);
  const { blob } = await compressImage(
    file,
    file.type || "image/jpeg",
    STORED_MAX_DIMENSION
  );
  const id = crypto.randomUUID();
  await withStore("readwrite", (store) => store.put(blob, id));
  return {
    id,
    month: taken && taken.getFullYear() === year ? taken.getMonth() : -1,
  };
}
