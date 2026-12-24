/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import process from "node:process";
import { devDbPlugin } from "./dev/devDbPlugin.ts";

const host = process.env.TAURI_DEV_HOST;

// https://vite.dev/config/
export default defineConfig(() => ({
  plugins: [react(), tailwindcss(), devDbPlugin()],

  // Desktop app loads the bundle from disk, so one larger chunk is fine.
  // Small fonts stay files: the content security policy blocks fonts inlined as data URLs.
  build: { chunkSizeWarningLimit: 1500, assetsInlineLimit: (file) => (file.endsWith(".woff2") ? false : undefined) },

  // Keep Rust errors visible in `tauri dev`
  clearScreen: false,
  // Tauri expects a fixed port
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host ? { protocol: "ws", host, port: 1421 } : undefined,
    watch: { ignored: ["**/src-tauri/**"] },
  },

  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
}));
