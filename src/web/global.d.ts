/* eslint-disable @typescript-eslint/no-explicit-any */
// Global typing for the browser API surface that replaces the Electron preload
// bridge, plus the Matomo analytics globals used by the renderer.

export {};

declare global {
  interface SleekStoreApi {
    getConfig: (key?: string) => any;
    setConfig: (property: string, value: any, rerender?: boolean) => void;
    setFilters: (property: string, value: any) => void;
    getFilters: (key: string) => any;
    notifiedTodoObjects: (value: any) => void;
  }

  interface SleekIpcRendererApi {
    send: (channel: string, ...args: any[]) => void;
    on: (channel: string, listener: (...args: any[]) => void) => () => void;
    off: (channel: string, listener: (...args: any[]) => void) => void;
  }

  interface Window {
    api: {
      store: SleekStoreApi;
      ipcRenderer: SleekIpcRendererApi;
    };
    _mtm: any[];
    _paq: any[];
  }
}
