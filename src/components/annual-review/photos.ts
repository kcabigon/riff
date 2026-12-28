// The Annual Review's photo, kept in the writer's browser. The picked photo
// is shrunk and stored in the browser's own database; nothing is uploaded
// until the writer keeps the review in Riff.

import { compressImage } from "@/lib/compress-image";

// Longest side of the stored photo: plenty for a phone screen and the card
const STORED_MAX_DIMENSION = 1600;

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

export const clearPhotos = () =>
  withStore("readwrite", (store) => store.clear());

/**
 * Takes in a picked photo: checks the browser can show it, shrinks it, and
 * stores it. Returns the id it is kept under.
 */
export async function addPhoto(file: File): Promise<string> {
  // A file the browser can't show as a picture is turned away here, not left
  // as a broken square
  const picture = await createImageBitmap(file);
  picture.close();
  const { blob } = await compressImage(
    file,
    file.type || "image/jpeg",
    STORED_MAX_DIMENSION
  );
  const id = crypto.randomUUID();
  // One photo at a time: the new one replaces whatever was there
  await clearPhotos();
  await withStore("readwrite", (store) => store.put(blob, id));
  return id;
}
