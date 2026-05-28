const { defineConfig } = require("vite");
const react = require("@vitejs/plugin-react").default;
const tailwindcss = require("@tailwindcss/vite").default;
const tsconfigPaths = require("vite-tsconfig-paths").default;
const path = require("path");
const { browserslistToTargets } = require("lightningcss");

// Target Chrome 108 (Electron 22 / Windows 7 compatible).
// Lightning CSS downlevels modern features (color-mix, oklch, @property...)
const targets = browserslistToTargets(["chrome 108"]);

module.exports = defineConfig({
  root: path.resolve(__dirname),
  base: "./",
  plugins: [react(), tailwindcss(), tsconfigPaths({ projects: [path.resolve(__dirname, "..", "tsconfig.json")] })],
  resolve: {
    alias: { "@": path.resolve(__dirname, "..", "src") },
  },
  css: {
    transformer: "lightningcss",
    lightningcss: { targets, drafts: { customMedia: true } },
  },
  build: {
    outDir: path.resolve(__dirname, "..", "dist-electron-renderer"),
    emptyOutDir: true,
    sourcemap: false,
    cssMinify: "lightningcss",
    target: ["chrome108"],
  },
});
