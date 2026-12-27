// Where zines are kept: in this browser only, any number of them from each
// source (your own writing, a riff, a club). Choices go in localStorage; a
// cover photo picked from the computer is too big for that and goes in
// IndexedDB, under the same key.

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

// There used to be one zine per source, kept without an id
const FIRST = "1";

const userPrefix = (userId: string) => `riff:zine:${userId}:`;

export const zineKey = (userId: string, source: ZineSource, id: string) =>
  userPrefix(userId) +
  sourcePath(source).join(":") +
  (id === FIRST ? "" : `#${id}`);

export const newZineId = () => Date.now().toString(36);

/** A zine kept in this browser. */
export interface SavedZine {
  id: string;
  key: string;
  // Its source, as in the address: "mine", "riff/[id]" or "club/[id]"
  from: string;
  zine: Zine;
}

/** Every zine this person has here, the last one worked on first. */
export function listZines(userId: string): SavedZine[] {
  const prefix = userPrefix(userId);
  let keys: string[] = [];
  try {
    keys = Object.keys(window.localStorage);
  } catch {
    // (as in loadZine)
  }
  return keys
    .flatMap((key) => {
      const zine = key.startsWith(prefix) ? loadZine(key) : null;
      if (!zine) return [];
      const [path, id = FIRST] = key.slice(prefix.length).split("#");
      return [{ id, key, from: path.replace(":", "/"), zine }];
    })
    .sort((a, b) => (b.zine.savedAt ?? 0) - (a.zine.savedAt ?? 0));
}

/** What tells one zine from another by its cover. */
export const coverWords = ({ name, title }: Zine["cover"]) =>
  `${name}\n${title}`;

/** A second zine just like one, as a draft; false when it couldn't be kept. */
export async function copyZine(key: string, copyKey: string): Promise<boolean> {
  const zine = loadZine(key);
  // (deleted in another tab)
  if (!zine) return true;
  try {
    if (zine.cover.photo === "own") {
      const photo = await loadCoverPhoto(key);
      if (photo) await saveCoverPhoto(copyKey, photo);
    }
  } catch {
    return false;
  }
  return saveZine(copyKey, {
    ...zine,
    finishedAt: undefined,
    copyOf: coverWords(zine.cover),
  });
}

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

/** Marks it finished, or a draft again; false when the browser wouldn't. */
export function finishZine(key: string, finishedAt?: number): boolean {
  // (as it is now: it can have been changed in another tab)
  const zine = loadZine(key);
  return !zine || saveZine(key, { ...zine, finishedAt });
}

export function removeZine(key: string) {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // (nothing could be saved there either)
  }
  withStore("readwrite", (store) => store.delete(key)).catch(() => {
    // (nor a photo)
  });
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
