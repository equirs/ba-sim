import { describe, expect, it } from "vitest";
import { SCRIPTS } from "./catalog";
import { builtInSource } from "./sources";

describe("built-in sources", () => {
  it.each(SCRIPTS.map((info) => [info.id]))("finds the declaration of %s", async (id) => {
    const { text, start } = await builtInSource(id);
    const declaration = text.slice(start, text.indexOf(`id: "${id}"`));
    expect(declaration).toMatch(/^(\/\*\*|\/\/|export )/);
    expect(declaration.match(/\nexport /g)?.length ?? 0).toBeLessThanOrEqual(1);
  });
});
