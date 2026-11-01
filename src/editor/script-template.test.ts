import { describe, expect, it } from "vitest";
import { ROLES } from "../sim/game";
import { loadNativeScript } from "../sim/scripting/sandbox/native-script";
import { scriptTemplate } from "./script-template";

describe("scriptTemplate", () => {
  it.each(ROLES)("starts a %s script that loads", (role) => {
    expect(loadNativeScript(scriptTemplate(role, 9, () => false))).toMatchObject({ role, waves: [9] });
  });

  it("takes the first free id", () => {
    const taken = new Set(["my-healer", "my-healer-2"]);
    const info = loadNativeScript(scriptTemplate("healer", 1, (id) => taken.has(id)));
    expect(info).toMatchObject({ id: "my-healer-3", name: "My healer 3" });
  });
});
