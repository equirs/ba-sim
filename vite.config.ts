import { defineConfig } from "vitest/config";

export default defineConfig({
  // relative asset paths so the build works from any static host subpath (e.g. GitHub Pages)
  base: "./",
  // the 3D view's chunk is mostly Three.js, and loads only when the view is turned on
  build: { chunkSizeWarningLimit: 600 },
  test: {
    include: ["src/**/*.test.ts"],
  },
});
