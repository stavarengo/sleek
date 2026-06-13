import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath, URL } from "url";

const root = fileURLToPath(new URL(".", import.meta.url));
const src = fileURLToPath(new URL("./src", import.meta.url));

// sleek runs entirely in the browser. The former Electron "main process"
// modules under src/main now use web platform APIs (File System Access,
// FileSystemObserver, Notifications, localStorage/IndexedDB) and are bundled
// together with the React renderer into a single static web app.
export default defineConfig({
  root: fileURLToPath(new URL("./src/renderer", import.meta.url)),
  // Relative base so the build can be served from any static host or sub-path.
  base: "./",
  plugins: [react()],
  resolve: {
    alias: {
      "@sleek-types": fileURLToPath(
        new URL("./src/@types/index.ts", import.meta.url),
      ),
      "@": src,
    },
  },
  // Some renderer code (and analytics) still reads process.env.NODE_ENV.
  define: {
    "process.env.NODE_ENV": JSON.stringify(
      process.env.NODE_ENV || "production",
    ),
  },
  build: {
    outDir: fileURLToPath(new URL("./dist", import.meta.url)),
    emptyOutDir: true,
    sourcemap: true,
  },
  server: {
    // Allow importing assets (icons, svg) that live outside the renderer root.
    fs: {
      allow: [root],
    },
  },
});
