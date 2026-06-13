// Browser replacement for the former electron-store based settings layer.
//
// Three named stores (config, filters, notificationHashes) are persisted to
// localStorage. The class keeps the small slice of the electron-store API that
// sleek relied on: get / set / delete, onDidChange and onDidAnyChange, plus
// versioned migrations that seed default settings on first run.

import { dataRequest, searchString } from "./DataRequest/DataRequest";
import { HandleError } from "./Shared";
import { createFileWatcher } from "./File/Watcher";
import { HandleTheme } from "./Theme";
import { emit } from "../web/bus";
import { SettingStore } from "@sleek-types";
import pkg from "../../package.json";

const APP_VERSION: string = pkg.version;

type AnyRecord = Record<string, unknown>;
type ChangeListener = (newValue: unknown, oldValue: unknown) => void;
type AnyChangeListener = (newValue: AnyRecord, oldValue: AnyRecord) => void;

function clone<T>(value: T): T {
  if (value === undefined || value === null) return value;
  try {
    return structuredClone(value);
  } catch {
    return JSON.parse(JSON.stringify(value));
  }
}

function compareVersions(a: string, b: string): number {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff > 0 ? 1 : -1;
  }
  return 0;
}

type Migration = (store: WebStore<AnyRecord>) => void;

class WebStore<T extends object = AnyRecord> {
  private storageKey: string;
  private data: AnyRecord = {};
  private anyListeners: AnyChangeListener[] = [];
  private keyListeners = new Map<string, ChangeListener[]>();

  constructor(options: {
    name: string;
    migrations?: Record<string, Migration>;
  }) {
    this.storageKey = `sleek:${options.name}`;
    this.data = this.read();
    if (options.migrations) this.runMigrations(options.migrations);
  }

  private read(): AnyRecord {
    try {
      const raw = localStorage.getItem(this.storageKey);
      return raw ? (JSON.parse(raw) as AnyRecord) : {};
    } catch {
      return {};
    }
  }

  private write(): void {
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(this.data));
    } catch (error) {
      console.error(`Failed to persist store ${this.storageKey}:`, error);
    }
  }

  private runMigrations(migrations: Record<string, Migration>): void {
    const internal = this.data.__internal__ as
      | { migrations?: { version?: string } }
      | undefined;
    const current = internal?.migrations?.version ?? "0.0.0";
    const versions = Object.keys(migrations).sort(compareVersions);
    for (const version of versions) {
      if (compareVersions(version, current) > 0) {
        try {
          migrations[version](this as unknown as WebStore<AnyRecord>);
        } catch (error) {
          console.error(`Migration ${version} failed:`, error);
        }
      }
    }
    this.data.__internal__ = { migrations: { version: APP_VERSION } };
    this.write();
  }

  get(): T;
  get<K extends keyof T>(key: K): T[K];
  get<K extends keyof T>(key?: K): T | T[K] {
    if (key === undefined) return clone(this.data) as T;
    return clone(this.data[key as string]) as T[K];
  }

  set<K extends keyof T>(key: K, value: T[K]): void {
    const k = key as string;
    const oldValue = this.data[k];
    const changed = JSON.stringify(oldValue) !== JSON.stringify(value);
    const oldSnapshot = { ...this.data };
    this.data[k] = value as unknown;
    this.write();
    if (changed) {
      this.keyListeners
        .get(k)
        ?.forEach((listener) => listener(clone(value), clone(oldValue)));
    }
    this.anyListeners.forEach((listener) => listener(this.data, oldSnapshot));
  }

  delete<K extends keyof T>(key: K): void {
    const k = key as string;
    if (!(k in this.data)) return;
    const oldValue = this.data[k];
    const oldSnapshot = { ...this.data };
    delete this.data[k];
    this.write();
    this.keyListeners
      .get(k)
      ?.forEach((listener) => listener(undefined, clone(oldValue)));
    this.anyListeners.forEach((listener) => listener(this.data, oldSnapshot));
  }

  onDidAnyChange(listener: AnyChangeListener): void {
    this.anyListeners.push(listener);
  }

  onDidChange<K extends keyof T>(
    key: K,
    listener: (newValue: T[K], oldValue: T[K]) => void,
  ): void {
    const list = this.keyListeners.get(key as string) ?? [];
    list.push(listener as ChangeListener);
    this.keyListeners.set(key as string, list);
  }
}

const systemPrefersDark = (): boolean =>
  typeof window !== "undefined" && window.matchMedia
    ? window.matchMedia("(prefers-color-scheme: dark)").matches
    : false;

const distributionChannel = (): string => "Web";

const migrations: Record<string, Migration> = {
  "2.0.0": (config) => {
    console.log("Creating new default configuration for v2.0.0");
    config.set("sorting", [
      { id: "1", value: "priority", invert: false },
      { id: "2", value: "projects", invert: false },
      { id: "3", value: "contexts", invert: false },
      { id: "4", value: "due", invert: false },
      { id: "5", value: "t", invert: false },
      { id: "6", value: "completed", invert: false },
      { id: "7", value: "created", invert: false },
      { id: "8", value: "rec", invert: false },
      { id: "9", value: "pm", invert: false },
    ]);
    config.set("accordionOpenState", [
      true,
      true,
      true,
      false,
      false,
      false,
      false,
      false,
      false,
    ]);
    config.set("files", []);
    config.set("appendCreationDate", false);
    config.set("showCompleted", true);
    config.set("showHidden", false);
    config.set("windowMaximized", false);
    config.set("fileSorting", false);
    config.set("convertRelativeToAbsoluteDates", true);
    config.set("thresholdDateInTheFuture", true);
    config.set("colorTheme", "system");
    config.set("shouldUseDarkColors", systemPrefersDark());
    config.set("notificationsAllowed", true);
    config.set("notificationThreshold", 2);
    config.set("showFileTabs", true);
    config.set("isNavigationOpen", true);
    config.set("customStylesPath", "");
    config.set("tray", false);
    config.set("zoom", 100);
    config.set("multilineTextField", false);
    config.set("useMultilineForBulkTodoCreation", false);
    config.set("matomo", true);
  },
  "2.0.1": (config) => {
    config.set("anonymousUserId", crypto.randomUUID());
  },
  "2.0.2": (config) => {
    config.set("dueDateInTheFuture", true);
  },
  "2.0.4": (config) => {
    config.delete("multilineTextField");
    config.delete("isDrawerOpen");
    config.delete("useMultilineForBulkTodoCreation");
    config.set("bulkTodoCreation", false);
    config.set("disableAnimations", false);
  },
  "2.0.10": (config) => {
    config.set("useHumanFriendlyDates", false);
    config.set("excludeLinesWithPrefix", null);
  },
  "2.0.12": (config) => {
    config.set("channel", distributionChannel());
  },
  "2.0.13": (config) => {
    config.set("weekStart", 1);
    config.delete("language");
  },
  "2.0.14": (config) => {
    config.set("menuBarVisibility", true);
  },
  "2.0.17": (config) => {
    config.set("compact", false);
    config.set("sortCompletedLast", false);
  },
  "2.0.19": (config) => {
    config.set("invertTrayColor", false);
    config.set("startMinimized", false);
  },
};

// Settings whose change requires the todo grid to be recomputed and re-sent.
const rerenderDefinition: Record<string, boolean> = {
  sorting: true,
  files: true,
  showCompleted: true,
  showHidden: true,
  fileSorting: true,
  thresholdDateInTheFuture: true,
  dueDateInTheFuture: true,
  sortCompletedLast: true,
  notificationThreshold: true,
};

function findChanges(oldValue: AnyRecord, newValue: AnyRecord): void {
  for (const key in newValue) {
    if (JSON.stringify(newValue[key]) !== JSON.stringify(oldValue[key])) {
      if (rerenderDefinition[key]) {
        emit("requestData", dataRequest(searchString));
        return;
      }
    }
  }
}

export const SettingsStore = new WebStore<SettingStore>({
  name: "config",
  migrations,
});

export const FiltersStore = new WebStore({
  name: "filters",
  migrations: {
    "2.0.19": (filters) => {
      filters.set("attributes", {});
    },
  },
});

export const NotificationsStore = new WebStore({
  name: "notificationHashes",
});

// ── Reactivity ────────────────────────────────────────────────────────────

SettingsStore.onDidAnyChange((newValue, oldValue) => {
  try {
    findChanges(oldValue, newValue);
    emit("settingsChanged", clone(newValue));
  } catch (error) {
    if (error instanceof Error) HandleError(error);
  }
});

SettingsStore.onDidChange("files", (newValue) => {
  try {
    if (!newValue) return;
    createFileWatcher(newValue);
  } catch (error) {
    if (error instanceof Error) HandleError(error);
  }
});

SettingsStore.onDidChange("colorTheme", (colorTheme) => {
  try {
    HandleTheme(colorTheme as string);
  } catch (error) {
    if (error instanceof Error) HandleError(error);
  }
});

// Filter changes (attribute filters and search filters) must recompute the grid.
// In the desktop app this happened via a file watcher on filters.json.
FiltersStore.onDidAnyChange(() => {
  try {
    emit("requestData", dataRequest(searchString));
  } catch (error) {
    if (error instanceof Error) HandleError(error);
  }
});
