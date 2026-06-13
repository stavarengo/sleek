import { describe, it, expect, vi, beforeEach } from "vitest";
import { computeShouldUseDarkColors, HandleTheme } from "./Theme";

const setMock = vi.fn();
const getMock = vi.fn();

vi.mock("./Shared", () => ({
  HandleError: vi.fn(),
}));

vi.mock("./Stores", () => ({
  SettingsStore: {
    set: (...args: unknown[]) => setMock(...args),
    get: (...args: unknown[]) => getMock(...args),
  },
}));

function stubMatchMedia(prefersDark: boolean): void {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: prefersDark,
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
}

describe("computeShouldUseDarkColors", () => {
  beforeEach(() => {
    setMock.mockClear();
    getMock.mockClear();
    stubMatchMedia(false);
  });

  it("returns true for the explicit dark theme", () => {
    expect(computeShouldUseDarkColors("dark")).toBe(true);
  });

  it("returns false for the explicit light theme", () => {
    expect(computeShouldUseDarkColors("light")).toBe(false);
  });

  it("follows the OS (dark) when set to system", () => {
    stubMatchMedia(true);
    expect(computeShouldUseDarkColors("system")).toBe(true);
  });

  it("follows the OS (light) when set to system", () => {
    stubMatchMedia(false);
    expect(computeShouldUseDarkColors("system")).toBe(false);
  });

  it("falls back to system for an unknown theme", () => {
    stubMatchMedia(true);
    expect(computeShouldUseDarkColors("unknown")).toBe(true);
  });
});

describe("HandleTheme", () => {
  beforeEach(() => {
    setMock.mockClear();
    getMock.mockClear();
    stubMatchMedia(false);
  });

  it("stores dark when the dark theme is selected", () => {
    HandleTheme("dark");
    expect(setMock).toHaveBeenCalledWith("shouldUseDarkColors", true);
  });

  it("stores light when the light theme is selected", () => {
    HandleTheme("light");
    expect(setMock).toHaveBeenCalledWith("shouldUseDarkColors", false);
  });

  it("stores the OS preference when set to system", () => {
    stubMatchMedia(true);
    HandleTheme("system");
    expect(setMock).toHaveBeenCalledWith("shouldUseDarkColors", true);
  });

  it("falls back to system when the theme is undefined", () => {
    stubMatchMedia(false);
    HandleTheme(undefined);
    expect(setMock).toHaveBeenCalledWith("shouldUseDarkColors", false);
  });
});
