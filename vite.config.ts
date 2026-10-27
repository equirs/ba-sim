import { defineConfig } from "vitest/config";

export default defineConfig({
  // relative asset paths so the build works from any static host subpath (e.g. GitHub Pages)
  base: "./",
  test: {
    include: ["src/**/*.test.ts"],
  },
});
