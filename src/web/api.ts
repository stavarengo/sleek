// Installs `window.api` — the browser implementation of what used to be the
// Electron preload bridge.
//
// This module MUST be imported before any renderer module that reads
// `window.api` at load time. It:
//   1. wires the settings/filters/notifications stores into `window.api.store`
//      (synchronous, matching the former sendSync semantics),
//   2. exposes the in-browser message bus as `window.api.ipcRenderer`,
//   3. registers the backend message handlers (importing ./IpcMain),
//   4. installs global keyboard shortcuts, and
//   5. boots the backend (restoring files, starting the watcher).

import {
  SettingsStore,
  FiltersStore,
  NotificationsStore,
} from "../main/Stores";
import * as bus from "./bus";
import "../main/IpcMain";
import { initBackend } from "../main/index";
import { installKeyboardShortcuts } from "./keyboard";
import { SettingStore } from "@sleek-types";

const store = {
  getConfig(key?: string): unknown {
    return key === undefined
      ? SettingsStore.get()
      : SettingsStore.get(key as keyof SettingStore);
  },
  setConfig(property: string, value: unknown): void {
    SettingsStore.set(property as keyof SettingStore, value as never);
  },
  setFilters(property: string, value: unknown): void {
    FiltersStore.set(property, value);
  },
  getFilters(key: string): unknown {
    return FiltersStore.get(key);
  },
  notifiedTodoObjects(value: unknown): void {
    NotificationsStore.set("notificationHashes", value);
  },
};

const ipcRenderer = {
  send(channel: string, ...args: unknown[]): void {
    bus.send(channel, ...args);
  },
  on(channel: string, listener: (...args: unknown[]) => void): () => void {
    return bus.on(channel, listener);
  },
  off(channel: string, listener: (...args: unknown[]) => void): void {
    bus.off(channel, listener);
  },
};

window.api = { store, ipcRenderer };

installKeyboardShortcuts();

// Boot the backend (restore persisted files, start watching, request data).
void initBackend();
