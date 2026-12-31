import { defineConfig } from "vitest/config";
import { htmlIncludes } from "./html-includes.js";

// tests of a strat's results, e.g. when its waves end
const STRAT_TESTS = "src/**/*.strat.test.ts";

export default defineConfig({
  plugins: [htmlIncludes()],
  // built-in scripts import the "ba-sim" modules as shared scripts do, e.g. "ba-sim/tiles" from module/tiles.ts
  resolve: { alias: { "ba-sim": "/src/ba-sim" } },
  // relative asset paths so the build works from any static host subpath (e.g. GitHub Pages)
  base: "./",
  build: {
    // the 3D view's chunk is mostly Three.js, and loads only when the view is turned on
    chunkSizeWarningLimit: 600,
    // the script editor is its own page, so Monaco loads only there
    rolldownOptions: { input: { main: "index.html", editor: "editor.html" } },
  },
  // Vite's start-up scan skips files loaded as workers, so it would find the TypeScript worker's imports only once the
  // editor opens, then reload every open page
  optimizeDeps: { entries: ["index.html", "editor.html", "src/editor/worker/script-worker.ts"] },
  server: {
    // TypeDoc rewrites the API reference while the server runs (e.g. `npm run docs`), which would reload every open page
    // and stop the server from serving the rewritten pages
    watch: { ignored: ["**/public/api/**"] },
  },
  test: {
    // tests that play many waves can come close to 5 seconds, the default, when every core is busy
    testTimeout: 10_000,
    projects: [
      { extends: true, test: { name: "unit", include: ["src/**/*.test.ts"], exclude: [STRAT_TESTS] } },
      { extends: true, test: { name: "strats", include: [STRAT_TESTS] } },
    ],
    coverage: { include: ["src/**/*.ts"], reporter: ["text-summary", "html"] },
  },
});
