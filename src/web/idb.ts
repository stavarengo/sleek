// Minimal promise-based IndexedDB wrapper.
//
// Used to persist FileSystemFileHandle objects (which are structured-cloneable)
// together with the last-known file content, so that sleek can restore the
// user's open files across reloads and show their contents immediately — even
// before the File System Access permission has been re-granted.

const DB_NAME = "sleek";
const DB_VERSION = 1;
const STORE_FILES = "files";

export interface StoredFile {
  id: string;
  handle: FileSystemFileHandle;
  content: string;
  name: string;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is not available in this environment"));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_FILES)) {
        db.createObjectStore(STORE_FILES, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return dbPromise;
}

function tx<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const transaction = db.transaction(STORE_FILES, mode);
        const store = transaction.objectStore(STORE_FILES);
        const request = run(store);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      }),
  );
}

export async function idbGetAllFiles(): Promise<StoredFile[]> {
  try {
    return (
      (await tx<StoredFile[]>("readonly", (store) => store.getAll())) || []
    );
  } catch (error) {
    console.warn("Could not read persisted files from IndexedDB:", error);
    return [];
  }
}

export async function idbPutFile(file: StoredFile): Promise<void> {
  try {
    await tx("readwrite", (store) => store.put(file));
  } catch (error) {
    console.warn("Could not persist file to IndexedDB:", error);
  }
}

export async function idbDeleteFile(id: string): Promise<void> {
  try {
    await tx("readwrite", (store) => store.delete(id));
  } catch (error) {
    console.warn("Could not delete file from IndexedDB:", error);
  }
}
