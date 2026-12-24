import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { RendererEvent } from "typedoc";
import { runnerImport } from "vite";

/** Loads the TypeScript plugin through Vite, since it draws the arena with the sim's own code. */
export async function load(app) {
  const { module } = await runnerImport("/src/api-docs/plugin.ts");
  module.load(app);
  app.renderer.on(RendererEvent.END, ({ outputDirectory }) => {
    for (const [path, image] of Object.entries(module.arenaImages())) {
      writeFileSync(join(outputDirectory, path), image);
    }
  });
}
