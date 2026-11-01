import { describe, expect, it } from "vitest";
import { SCRIPTS } from "./catalog";
import { builtInSource } from "./sources";

describe("built-in sources", () => {
  it.each(SCRIPTS.map((info) => [info.id]))("has a file named after %s", async (id) => {
    expect(await builtInSource(id)).toContain(`id: "${id}",`);
  });
});
