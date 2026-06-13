/* eslint-disable @typescript-eslint/no-explicit-any */
// In-browser message bus.
//
// In the Electron version, the renderer and the "main process" communicated
// over IPC (ipcRenderer/ipcMain). In the web version everything runs in a
// single browsing context, so this module provides a tiny event bus that keeps
// the exact same channel-based contract:
//
//   • The renderer registers listeners with on()/off() and receives messages
//     emitted by the backend (the former main process) — this replaces
//     ipcRenderer.on / mainWindow.webContents.send.
//   • The backend registers a handler per channel with handle(); the renderer
//     triggers it through send(), and the handler answers via event.reply()
//     — this replaces ipcMain.on / event.reply.
//
// Dispatch is synchronous so that handlers triggered from a user gesture (e.g.
// opening a file) keep the transient user activation required by the File
// System Access API.

export type BusListener = (...args: any[]) => void;

export interface IpcEvent {
  reply: (channel: string, ...args: any[]) => void;
  returnValue?: unknown;
}

export type BusHandler = (event: IpcEvent, ...args: any[]) => void;

const listeners = new Map<string, Set<BusListener>>();
const handlers = new Map<string, BusHandler>();

/** Register a renderer-side listener for messages coming from the backend. */
export function on(channel: string, listener: BusListener): () => void {
  let set = listeners.get(channel);
  if (!set) {
    set = new Set();
    listeners.set(channel, set);
  }
  set.add(listener);
  return () => off(channel, listener);
}

/** Remove a renderer-side listener. */
export function off(channel: string, listener: BusListener): void {
  listeners.get(channel)?.delete(listener);
}

/** Backend → renderer. Replaces mainWindow.webContents.send / event.reply. */
export function emit(channel: string, ...args: any[]): void {
  const set = listeners.get(channel);
  if (!set) return;
  for (const listener of [...set]) {
    try {
      listener(...args);
    } catch (error) {
      console.error(`Error in listener for "${channel}":`, error);
    }
  }
}

/** Register a backend handler for a channel. Replaces ipcMain.on. */
export function handle(channel: string, handler: BusHandler): void {
  handlers.set(channel, handler);
}

/** Remove a backend handler. Replaces ipcMain.off. */
export function removeHandler(channel: string): void {
  handlers.delete(channel);
}

/** Renderer → backend. Replaces ipcRenderer.send. */
export function send(channel: string, ...args: any[]): void {
  const handler = handlers.get(channel);
  if (!handler) {
    console.warn(`No backend handler registered for channel "${channel}"`);
    return;
  }
  const event: IpcEvent = {
    reply: (replyChannel: string, ...replyArgs: any[]) =>
      emit(replyChannel, ...replyArgs),
  };
  try {
    handler(event, ...args);
  } catch (error) {
    console.error(`Error handling channel "${channel}":`, error);
  }
}
