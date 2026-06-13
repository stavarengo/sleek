import { describe, it, expect } from "vitest";
// Importing the installer wires up window.api (overriding the test mock from
// setupTests) and boots the backend. This is an end-to-end smoke test of the
// browser bridge that replaced the Electron preload + main process.
import "./api";

interface RequestedDataLike {
  headers: { availableObjects: number };
  todoData: unknown[];
}

describe("web api bridge", () => {
  it("installs window.api with a store and ipcRenderer", () => {
    expect(window.api).toBeDefined();
    expect(typeof window.api.store.getConfig).toBe("function");
    expect(typeof window.api.store.setConfig).toBe("function");
    expect(typeof window.api.ipcRenderer.send).toBe("function");
    expect(typeof window.api.ipcRenderer.on).toBe("function");
  });

  it("seeds default settings through the migrations", () => {
    const settings = window.api.store.getConfig();
    expect(settings.colorTheme).toBe("system");
    expect(Array.isArray(settings.sorting)).toBe(true);
    expect(settings.showCompleted).toBe(true);
    expect(settings.__internal__.migrations.version).toBeTruthy();
  });

  it("reads and writes settings synchronously", () => {
    window.api.store.setConfig("zoom", 123);
    expect(window.api.store.getConfig("zoom")).toBe(123);
  });

  it("round-trips a data request over the in-browser bus", () => {
    const received: RequestedDataLike[] = [];
    const unsubscribe = window.api.ipcRenderer.on(
      "requestData",
      (data: RequestedDataLike) => received.push(data),
    );

    window.api.ipcRenderer.send("requestData", "");

    expect(received.length).toBeGreaterThan(0);
    // No file is open in the test, so the request returns the empty shape.
    expect(received[0].headers.availableObjects).toBe(0);
    expect(Array.isArray(received[0].todoData)).toBe(true);

    unsubscribe();
  });

  it("delivers settingsChanged to subscribers when a setting changes", () => {
    let latest: { zoom?: number } | null = null;
    const unsubscribe = window.api.ipcRenderer.on(
      "settingsChanged",
      (settings: { zoom?: number }) => {
        latest = settings;
      },
    );

    window.api.store.setConfig("zoom", 77);

    expect(latest).not.toBeNull();
    expect(latest!.zoom).toBe(77);

    unsubscribe();
  });
});
