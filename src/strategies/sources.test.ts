import { describe, expect, it } from "vitest";
import { compilerOptions } from "../../tsconfig.json";
import { SCRIPT_MODULES } from "../scripting/sandbox/script-module";
import { SCRIPTS } from "./catalog";
import { builtInSource } from "./sources";

describe("built-in sources", () => {
  it.each(SCRIPTS.map((info) => [info.id]))("has a file named after %s", async (id) => {
    expect(await builtInSource(id)).toContain(`id: "${id}",`);
  });

  // the browser runs built-in scripts from their source, where a sibling file can't be imported
  it.each(SCRIPTS.map((info) => [info.id]))("only imports script modules in %s", async (id) => {
    const imports = [...(await builtInSource(id)).matchAll(/from "([^"]+)"/g)].map(([, name]) => name);
    expect(imports.filter((name) => !(name! in SCRIPT_MODULES))).toEqual([]);
  });

  // otherwise the editor offers imports that scripts can't use, or marks a module they can use as missing
  it("can import the modules in tsconfig.json's paths, and no others", () => {
    const paths = Object.entries(SCRIPT_MODULES).map(([name, path]) => [
      name,
      [`${path.replace("./", "./src/ba-sim/")}.ts`],
    ]);
    expect(compilerOptions.paths).toEqual(Object.fromEntries(paths));
  });
});
