// File watching — the web replacement for chokidar.
//
// Where available, the modern FileSystemObserver API natively notifies sleek
// when an observed file changes on disk. Browsers without it fall back to
// lightweight polling. Either way, when a change is detected the file is
// re-read into the cache and the grid is refreshed.
//
// This module also drives the "reconnect" flow: File System Access permissions
// do not survive a reload, so on the first user gesture sleek re-requests
// access to the previously opened files and refreshes them.

import { dataRequest, searchString } from "../DataRequest/DataRequest";
import { SettingsStore } from "../Stores";
import { HandleError } from "../Shared";
import { mainWindow, eventListeners } from "../index";
import { File } from "@sleek-types";
import {
  ensurePermission,
  hasHandle,
  getHandle,
  readFromDisk,
} from "../../web/fileSystem";

const POLL_INTERVAL_MS = 3000;

let observers: FileSystemObserver[] = [];
let pollTimer: ReturnType<typeof setInterval> | null = null;
let polling = false;
let gestureReconnectArmed = false;

function collectPaths(files: File[]): string[] {
  const paths: string[] = [];
  for (const file of files) {
    if (file.todoFilePath && hasHandle(file.todoFilePath))
      paths.push(file.todoFilePath);
    if (file.doneFilePath && hasHandle(file.doneFilePath))
      paths.push(file.doneFilePath);
  }
  return paths;
}

function notifyChange(label: string): void {
  try {
    const requestedData = dataRequest(searchString);
    mainWindow.webContents.send("requestData", requestedData);
    console.log(`${label} has been changed`);
  } catch (error) {
    HandleError(error as Error);
  }
}

function destroyWatchers(): void {
  for (const observer of observers) {
    try {
      observer.disconnect();
    } catch {
      // ignore
    }
  }
  observers = [];
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

function createFileWatcher(files: File[]): void {
  destroyWatchers();

  const hasActiveEntry = files.some((file) => file.active);
  if (!hasActiveEntry && files.length > 0) {
    files[0].active = true;
    SettingsStore.set("files", files);
  }

  const paths = collectPaths(files);
  if (paths.length === 0) return;

  if (typeof FileSystemObserver !== "undefined") {
    for (const path of paths) {
      const handle = getHandle(path);
      if (!handle) continue;
      const observer = new FileSystemObserver(async () => {
        if (await readFromDisk(path)) notifyChange(path);
      });
      observer
        .observe(handle)
        .catch((error) => console.warn(`Could not observe ${path}:`, error));
      observers.push(observer);
    }
  } else {
    // Polling fallback for browsers without FileSystemObserver.
    pollTimer = setInterval(async () => {
      if (polling) return;
      polling = true;
      try {
        for (const path of paths) {
          if (await readFromDisk(path)) notifyChange(path);
        }
      } finally {
        polling = false;
      }
    }, POLL_INTERVAL_MS);
  }

  eventListeners.watcher = { close: destroyWatchers };
}

/**
 * Initial synchronisation on startup: refresh files we can already access and
 * begin watching them. If access to any file needs to be re-granted (permission
 * does not persist across reloads), arm a one-shot reconnect on the next gesture.
 */
async function startFileSync(files: File[]): Promise<void> {
  let needsGesture = false;

  for (const path of collectPaths(files)) {
    // sleek edits files, so it ultimately needs readwrite access.
    const canWrite = await ensurePermission(path, "readwrite", false);
    if (canWrite) {
      await readFromDisk(path);
    } else {
      // Still refresh from disk if we at least have read access, so the latest
      // content shows immediately; defer the write grant to the next gesture.
      if (await ensurePermission(path, "read", false)) {
        await readFromDisk(path);
      }
      needsGesture = true;
    }
  }

  createFileWatcher(files);

  if (needsGesture) armGestureReconnect();
}

function armGestureReconnect(): void {
  if (gestureReconnectArmed || typeof window === "undefined") return;
  gestureReconnectArmed = true;

  const reconnect = async (): Promise<void> => {
    window.removeEventListener("pointerdown", reconnect);
    window.removeEventListener("keydown", reconnect);
    gestureReconnectArmed = false;

    const files = (SettingsStore.get("files") as File[]) || [];
    let reconnected = false;
    let stillNeedsGesture = false;

    for (const path of collectPaths(files)) {
      const granted = await ensurePermission(path, "readwrite", true);
      if (granted) {
        await readFromDisk(path);
        reconnected = true;
      } else {
        stillNeedsGesture = true;
      }
    }

    if (reconnected) {
      createFileWatcher(files);
      notifyChange("Reconnected files");
    }
    if (stillNeedsGesture) armGestureReconnect();
  };

  window.addEventListener("pointerdown", reconnect);
  window.addEventListener("keydown", reconnect);
}

export { createFileWatcher, startFileSync };
