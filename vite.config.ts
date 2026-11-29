import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  envPrefix: ["VITE_", "TAURI_ENV_*"],
  build: {
    // Tauri uses the system WebView, so we target Safari on macOS instead of
    // Vite's more modern default bundle target.
    target: process.env.TAURI_ENV_PLATFORM === "windows" ? "chrome105" : "safari13"
  },
  resolve: {
    alias: {
      "brackets-manager": path.resolve(__dirname, "forks/brackets-manager/src/index.ts"),
      "brackets-model": path.resolve(__dirname, "forks/brackets-model/src/index.ts")
    }
  },
  optimizeDeps: {
    entries: ["index.html"]
  },
  server: {
    port: 1420,
    strictPort: true
  }
});
