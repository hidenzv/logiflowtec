import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsconfigPaths from "vite-tsconfig-paths";
import path from "path";

// Standalone SPA build for Electron desktop packaging.
// Bypasses TanStack Start SSR — uses the generated routeTree directly.
export default defineConfig({
  root: path.resolve(__dirname),
  base: "./",
  plugins: [react(), tailwindcss(), tsconfigPaths({ projects: [path.resolve(__dirname, "..", "tsconfig.json")] })],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "..", "src"),
    },
  },
  build: {
    outDir: path.resolve(__dirname, "..", "dist-electron-renderer"),
    emptyOutDir: true,
    sourcemap: false,
  },
});
