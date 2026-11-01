import { defineConfig } from "vitest/config";

export default defineConfig({
  // built-in scripts import the "ba-sim" module as shared scripts do
  resolve: { alias: { "ba-sim": "/src/sim/scripting/module/index.ts" } },
  // relative asset paths so the build works from any static host subpath (e.g. GitHub Pages)
  base: "./",
  build: {
    // the 3D view's chunk is mostly Three.js, and loads only when the view is turned on
    chunkSizeWarningLimit: 600,
    // the script editor is its own page, so Monaco loads only there
    rolldownOptions: { input: { main: "index.html", editor: "editor.html" } },
  },
  test: {
    include: ["src/**/*.test.ts"],
  },
});
