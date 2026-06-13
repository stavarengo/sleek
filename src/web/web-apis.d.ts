// Ambient declarations for cutting-edge web platform APIs that are not yet part
// of the bundled TypeScript DOM library. sleek-web relies on these to replace
// the former Electron/Node capabilities with native browser features.

export {};

declare global {
  // ── FileSystemObserver ────────────────────────────────────────────────────
  // The modern replacement for chokidar: natively observe a file (or directory)
  // handle for changes. https://developer.mozilla.org/docs/Web/API/FileSystemObserver
  interface FileSystemObserverObserveOptions {
    recursive?: boolean;
  }

  type FileSystemChangeType =
    | "appeared"
    | "disappeared"
    | "errored"
    | "modified"
    | "moved"
    | "unknown";

  interface FileSystemChangeRecord {
    readonly root: FileSystemHandle;
    readonly changedHandle: FileSystemHandle;
    readonly relativePathComponents: ReadonlyArray<string>;
    readonly type: FileSystemChangeType;
    readonly relativePathMovedFrom: ReadonlyArray<string> | null;
  }

  type FileSystemObserverCallback = (
    records: FileSystemChangeRecord[],
    observer: FileSystemObserver,
  ) => void;

  class FileSystemObserver {
    constructor(callback: FileSystemObserverCallback);
    observe(
      handle: FileSystemHandle,
      options?: FileSystemObserverObserveOptions,
    ): Promise<void>;
    unobserve(handle: FileSystemHandle): void;
    disconnect(): void;
  }
}
