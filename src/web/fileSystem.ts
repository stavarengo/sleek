// File System Access engine — the web replacement for Node's `fs`.
//
// sleek's data pipeline (dataRequest → readFileContent) is synchronous, but the
// File System Access API is asynchronous. To bridge this, the engine keeps an
// in-memory content cache that is the source of truth for the synchronous read
// path. Disk I/O (reads on open/observe, atomic writes via a writable stream)
// happens asynchronously and keeps that cache in sync. Handles and last-known
// content are persisted in IndexedDB so open files survive reloads.

import { idbDeleteFile, idbGetAllFiles, idbPutFile, StoredFile } from "./idb";

export type PermissionMode = "read" | "readwrite";

// Permission helpers are not in the bundled DOM lib for every TS version.
type PermissionCapableHandle = FileSystemHandle & {
  queryPermission?: (descriptor: {
    mode: PermissionMode;
  }) => Promise<PermissionState>;
  requestPermission?: (descriptor: {
    mode: PermissionMode;
  }) => Promise<PermissionState>;
};

interface PickerWindow {
  showOpenFilePicker?: (options?: {
    multiple?: boolean;
    types?: { description: string; accept: Record<string, string[]> }[];
    excludeAcceptAllOption?: boolean;
  }) => Promise<FileSystemFileHandle[]>;
  showSaveFilePicker?: (options?: {
    suggestedName?: string;
    types?: { description: string; accept: Record<string, string[]> }[];
    excludeAcceptAllOption?: boolean;
  }) => Promise<FileSystemFileHandle>;
}

interface FileEntry {
  handle: FileSystemFileHandle;
  content: string;
  name: string;
}

const entries = new Map<string, FileEntry>();
const writeQueues = new Map<string, Promise<unknown>>();
// Number of in-flight writes per path. While > 0 the watcher must not pull
// content back from disk, otherwise it could momentarily revert a pending edit.
const pendingWrites = new Map<string, number>();

function markWriteStart(path: string): void {
  pendingWrites.set(path, (pendingWrites.get(path) ?? 0) + 1);
}

function markWriteEnd(path: string): void {
  const remaining = (pendingWrites.get(path) ?? 1) - 1;
  if (remaining <= 0) pendingWrites.delete(path);
  else pendingWrites.set(path, remaining);
}

export function isWritePending(path: string): boolean {
  return (pendingWrites.get(path) ?? 0) > 0;
}

export function isFileSystemAccessSupported(): boolean {
  return (
    typeof (window as unknown as PickerWindow).showOpenFilePicker === "function"
  );
}

const PICKER_TYPES = [
  {
    description: "Text files",
    accept: { "text/plain": [".txt"] as string[] },
  },
];

/** Synchronous read from the in-memory cache. Powers dataRequest/readFileContent. */
export function getContent(path: string): string {
  return entries.get(path)?.content ?? "";
}

export function hasHandle(path: string): boolean {
  return entries.has(path);
}

export function getName(path: string): string | undefined {
  return entries.get(path)?.name;
}

async function persist(path: string): Promise<void> {
  const entry = entries.get(path);
  if (!entry) return;
  const stored: StoredFile = {
    id: path,
    handle: entry.handle,
    content: entry.content,
    name: entry.name,
  };
  await idbPutFile(stored);
}

/** Ensure read or readwrite permission for a stored handle. */
export async function ensurePermission(
  path: string,
  mode: PermissionMode,
  interactive: boolean,
): Promise<boolean> {
  const entry = entries.get(path);
  if (!entry) return false;
  const handle = entry.handle as PermissionCapableHandle;
  const descriptor = { mode };
  try {
    if (handle.queryPermission) {
      if ((await handle.queryPermission(descriptor)) === "granted") return true;
    } else {
      // No permission API (some browsers): assume usable.
      return true;
    }
    if (interactive && handle.requestPermission) {
      return (await handle.requestPermission(descriptor)) === "granted";
    }
  } catch (error) {
    console.warn(`Permission check failed for ${entry.name}:`, error);
  }
  return false;
}

/** Read the file fresh from disk into the cache. Returns true if content changed. */
export async function readFromDisk(
  path: string,
  interactive = false,
): Promise<boolean> {
  const entry = entries.get(path);
  if (!entry) return false;
  // Don't fight an in-flight write — its atomic commit may not be visible yet.
  if (isWritePending(path)) return false;
  if (!(await ensurePermission(path, "read", interactive))) return false;
  try {
    const file = await entry.handle.getFile();
    const text = await file.text();
    if (text === entry.content) return false;
    entry.content = text;
    void persist(path);
    return true;
  } catch (error) {
    console.warn(`Could not read ${entry.name} from disk:`, error);
    return false;
  }
}

/**
 * Update the cache synchronously, then atomically persist to disk.
 * The File System Access writable stream writes to a swap file and atomically
 * commits on close(), which replaces the former temp-file + rename logic.
 */
export function setContent(path: string, content: string): Promise<void> {
  const entry = entries.get(path);
  if (!entry) {
    return Promise.reject(new Error(`No file handle for ${path}`));
  }
  // Synchronous cache update so the next dataRequest sees the new content.
  entry.content = content;
  markWriteStart(path);

  const previous = writeQueues.get(path) ?? Promise.resolve();
  const next = previous
    .catch(() => undefined)
    .then(async () => {
      if (!(await ensurePermission(path, "readwrite", false))) {
        throw new Error(
          `sleek does not have permission to write to ${entry.name}. ` +
            `Click the file to re-grant access.`,
        );
      }
      const writable = await entry.handle.createWritable();
      await writable.write(content + "\n");
      await writable.close();
      await persist(path);
    })
    .finally(() => markWriteEnd(path));
  writeQueues.set(path, next);
  return next;
}

async function findExisting(
  handle: FileSystemFileHandle,
): Promise<string | null> {
  for (const [path, entry] of entries) {
    try {
      if (await entry.handle.isSameEntry(handle)) return path;
    } catch {
      // ignore
    }
  }
  return null;
}

/** Register a freshly picked handle, reading its content. Dedupes by identity. */
export async function registerHandle(
  handle: FileSystemFileHandle,
): Promise<{ path: string; name: string; content: string }> {
  const existing = await findExisting(handle);
  if (existing) {
    const entry = entries.get(existing)!;
    return { path: existing, name: entry.name, content: entry.content };
  }
  const file = await handle.getFile();
  const content = await file.text();
  const path = crypto.randomUUID();
  entries.set(path, { handle, content, name: handle.name });
  await persist(path);
  return { path, name: handle.name, content };
}

export async function removeFile(path: string): Promise<void> {
  entries.delete(path);
  writeQueues.delete(path);
  await idbDeleteFile(path);
}

/** Restore persisted handles + content from IndexedDB into the cache. */
export async function loadPersisted(): Promise<void> {
  const files = await idbGetAllFiles();
  for (const file of files) {
    entries.set(file.id, {
      handle: file.handle,
      content: file.content,
      name: file.name,
    });
  }
}

export function getHandle(path: string): FileSystemFileHandle | undefined {
  return entries.get(path)?.handle;
}

/** Open a file via the system picker. */
export async function openPicker(): Promise<FileSystemFileHandle | null> {
  const picker = window as unknown as PickerWindow;
  if (!picker.showOpenFilePicker) {
    throw new Error(
      "This browser does not support the File System Access API. " +
        "Use a Chromium-based browser to open local files.",
    );
  }
  try {
    const [handle] = await picker.showOpenFilePicker({
      multiple: false,
      types: PICKER_TYPES,
      excludeAcceptAllOption: false,
    });
    return handle ?? null;
  } catch (error) {
    if ((error as DOMException)?.name === "AbortError") return null;
    throw error;
  }
}

/** Create a new file via the system save picker. */
export async function savePicker(
  suggestedName: string,
): Promise<FileSystemFileHandle | null> {
  const picker = window as unknown as PickerWindow;
  if (!picker.showSaveFilePicker) {
    throw new Error(
      "This browser does not support the File System Access API. " +
        "Use a Chromium-based browser to create local files.",
    );
  }
  try {
    const handle = await picker.showSaveFilePicker({
      suggestedName,
      types: PICKER_TYPES,
      excludeAcceptAllOption: false,
    });
    return handle;
  } catch (error) {
    if ((error as DOMException)?.name === "AbortError") return null;
    throw error;
  }
}
