// Where a zine is kept: in this browser only, one per source (your own
// writing, a riff, a club). Choices go in localStorage; a cover photo picked
// from the computer is too big for that and goes in IndexedDB.

import { NOISE, firstCover } from "./covers";
import {
  sourcePath,
  type CoverStyle,
  type Look,
  type Zine,
  type ZineSource,
  type ZineSourceInfo,
} from "./types";

const VERSION = 2;
const GONE: Record<string, CoverStyle> = {
  blocks: "full-grid",
  bordered: "minimal",
  labels: "minimal",
};

export const zineKey = (userId: string, source: ZineSource) =>
  `riff:zine:${userId}:${sourcePath(source).join(":")}`;

export function newZine(
  info: ZineSourceInfo,
  pieceIds: string[],
  look: Look | null
): Zine {
  const pieces = info.pieces.filter((p) => pieceIds.includes(p.id));
  return {
    version: VERSION,
    pieceIds,
    cover: firstCover(info, pieces, look),
    note: info.note,
    back: "dark-noise",
    textSize: "standard",
    pieces: {},
  };
}

export function loadZine(key: string): Zine | null {
  try {
    const saved = JSON.parse(window.localStorage.getItem(key) ?? "null");
    if (saved?.version !== VERSION) return null;
    // Some covers have changed since the first zines were made
    const { cover } = saved;
    const style =
      cover.style === "color" && cover.backgrounds.color === NOISE
        ? "riff"
        : (GONE[cover.style] ?? cover.style);
    return { ...saved, cover: { ...cover, style } } as Zine;
  } catch {
    // Storage can be unavailable (private windows), or hold something broken
    return null;
  }
}

/** Saves the zine; false when the browser wouldn't. */
export function saveZine(key: string, zine: Zine): boolean {
  try {
    window.localStorage.setItem(
      key,
      JSON.stringify({ ...zine, savedAt: Date.now() })
    );
    return true;
  } catch {
    return false;
  }
}

export function removeZine(key: string) {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // (nothing could be saved there either)
  }
}

const DB = "riff-zine";
const STORE = "cover-photos";

function withStore<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = window.indexedDB.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const transaction = open.result.transaction(STORE, mode);
      const request = run(transaction.objectStore(STORE));
      transaction.oncomplete = () => {
        open.result.close();
        resolve(request.result);
      };
      transaction.onabort = () => {
        open.result.close();
        reject(transaction.error);
      };
    };
  });
}

export const saveCoverPhoto = (key: string, photo: Blob) =>
  withStore("readwrite", (store) => store.put(photo, key));

export const loadCoverPhoto = (key: string): Promise<Blob | undefined> =>
  withStore<Blob | undefined>("readonly", (store) => store.get(key));
