// Web bootstrap for sleek.
//
// This module used to be the Electron main-process entry point. In the web
// build it provides the small surface the rest of the former main-process code
// expects — a `mainWindow` whose `webContents.send` routes through the in-browser
// message bus — plus `initBackend()`, which restores persisted files, starts
// the file watcher and asks for notification permission.

import { emit } from "../web/bus";
import { loadPersisted } from "../web/fileSystem";
import { SettingsStore } from "./Stores";
import { startFileSync } from "./File/Watcher";
import { dataRequest, searchString } from "./DataRequest/DataRequest";
import { maybeRequestNotificationPermission } from "./Notifications";
import { File } from "@sleek-types";

// Stand-in for Electron's BrowserWindow. Every backend `webContents.send(...)`
// now delivers a message to renderer listeners through the bus.
export const mainWindow = {
  webContents: {
    send: (channel: string, ...args: unknown[]) => emit(channel, ...args),
  },
};

// Retained for compatibility with code that referenced Electron's window
// lifecycle. In a single-page web app these are effectively no-ops.
export const eventListeners: Record<string, unknown> = {};

export const HandleCreateWindow = (): void => {
  try {
    window.focus();
  } catch {
    // ignore
  }
};

let initialized = false;

export async function initBackend(): Promise<void> {
  if (initialized) return;
  initialized = true;

  try {
    await loadPersisted();
  } catch (error) {
    console.warn("Could not restore persisted files:", error);
  }

  const files = (SettingsStore.get("files") as File[]) || [];

  // Request notification permission up front when notifications are enabled
  // (also retried on the first user gesture by the file-sync layer).
  void maybeRequestNotificationPermission();

  // Refresh accessible files from disk and begin watching them for changes.
  await startFileSync(files);

  // Render whatever could be restored immediately.
  emit("requestData", dataRequest(searchString));
}
