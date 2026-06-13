// Theme handling backed by the CSS `prefers-color-scheme` media query, the web
// replacement for Electron's nativeTheme. `shouldUseDarkColors` is derived from
// the user's colorTheme setting ("system" follows the OS) and kept in the
// settings store, which the renderer reads to pick the MUI palette.

import { SettingsStore } from "./Stores";
import { HandleError } from "./Shared";

const DARK_QUERY = "(prefers-color-scheme: dark)";

function systemPrefersDark(): boolean {
  if (
    typeof window === "undefined" ||
    typeof window.matchMedia !== "function"
  ) {
    return false;
  }
  return window.matchMedia(DARK_QUERY).matches;
}

export function computeShouldUseDarkColors(
  colorTheme: string | undefined,
): boolean {
  if (colorTheme === "dark") return true;
  if (colorTheme === "light") return false;
  return systemPrefersDark();
}

export function HandleTheme(colorTheme: string | undefined): void {
  try {
    SettingsStore.set(
      "shouldUseDarkColors",
      computeShouldUseDarkColors(colorTheme),
    );
  } catch (error) {
    if (error instanceof Error) HandleError(error);
  }
}

// Keep the "system" theme in sync with live OS appearance changes.
if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
  window.matchMedia(DARK_QUERY).addEventListener("change", () => {
    try {
      if (SettingsStore.get("colorTheme") === "system") {
        SettingsStore.set("shouldUseDarkColors", systemPrefersDark());
      }
    } catch (error) {
      if (error instanceof Error) HandleError(error);
    }
  });
}
