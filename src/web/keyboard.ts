// Global keyboard shortcuts.
//
// The Electron build exposed these as application-menu accelerators. In the web
// build they are handled with a single keydown listener that drives the same
// settings/bus actions, preserving sleek's keyboard behaviour.

import { SettingsStore, FiltersStore } from "../main/Stores";
import { emit } from "./bus";
import { checkArchiveReadiness } from "../main/File/Archive";
import { openFile } from "../main/File/Dialog";
import { activateFile } from "../main/File/File";
import { File, SettingStore } from "@sleek-types";

function toggle(key: keyof SettingStore): void {
  SettingsStore.set(key, !SettingsStore.get(key));
}

export function installKeyboardShortcuts(): void {
  if (typeof window === "undefined") return;

  window.addEventListener("keydown", (event: KeyboardEvent) => {
    const mod = event.ctrlKey || event.metaKey;
    // Every sleek shortcut uses Ctrl/Cmd; ignore everything else so typing is
    // never hijacked.
    if (!mod) return;

    const key = event.key.toLowerCase();
    const files = (SettingsStore.get("files") as File[]) || [];
    const hasFiles = files.length > 0;

    // ── Always available ────────────────────────────────────────────────
    if (mod && !event.altKey && event.key === ",") {
      event.preventDefault();
      emit("isSettingsOpen", true);
      return;
    }
    if (mod && event.altKey && key === "h") {
      event.preventDefault();
      toggle("isNavigationOpen");
      return;
    }
    if (mod && event.altKey && key === "d") {
      event.preventDefault();
      SettingsStore.set(
        "colorTheme",
        SettingsStore.get("shouldUseDarkColors") ? "light" : "dark",
      );
      return;
    }
    if (mod && !event.altKey && key === "o") {
      event.preventDefault();
      void openFile(false);
      return;
    }

    if (!hasFiles) return;

    // ── Require an open file ────────────────────────────────────────────
    if (mod && event.altKey && key === "a") {
      event.preventDefault();
      checkArchiveReadiness();
      return;
    }
    if (mod && !event.altKey && key === "b") {
      event.preventDefault();
      toggle("isDrawerOpen");
      return;
    }
    if (mod && !event.altKey && key === "n") {
      event.preventDefault();
      emit("isDialogOpen");
      return;
    }
    if (mod && !event.altKey && key === "f") {
      event.preventDefault();
      toggle("isSearchOpen");
      return;
    }
    if (mod && !event.altKey && event.key === "0") {
      event.preventDefault();
      FiltersStore.set("attributes", {});
      return;
    }
    if (mod && !event.altKey && /^[1-9]$/.test(event.key)) {
      const index = parseInt(event.key, 10) - 1;
      if (index < files.length) {
        event.preventDefault();
        activateFile(index);
      }
      return;
    }
    // Ctrl+H — toggle completed (without the modifier guard above it would
    // collide with Ctrl+Alt+H, which is handled earlier).
    if (event.ctrlKey && !event.altKey && !event.metaKey && key === "h") {
      event.preventDefault();
      toggle("showCompleted");
    }
  });
}
