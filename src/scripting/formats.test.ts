import { describe, expect, it } from "vitest";
import { fittingScripts } from "../script-library/team-picks";
import { PRESETS, SCRIPTS } from "../strategies/catalog";
import { SCROLL_ORDERS } from "../sim/player/scroll-order";
import { FORMATS, playsFormat } from "./formats";
import { checkMetadata } from "./sandbox/compile";
import { defenderScript } from "./script-info";

describe("formats", () => {
  it("cover every scroll order", () => {
    expect(FORMATS.map(({ order }) => order).sort()).toEqual(Object.keys(SCROLL_ORDERS).sort());
  });

  it("match each preset's scripts", () => {
    for (const { scrollOrder, seats } of PRESETS) {
      for (const { script } of Object.values(seats)) {
        expect(script.formats, script.id).toBeDefined();
        expect(playsFormat(script, scrollOrder), script.id).toBe(true);
      }
    }
  });

  it("limit the scripts a seat lists", () => {
    const anyFormat = defenderScript({ id: "any", name: "Any", role: "defender", waves: [5], *run() {} });
    const listed = fittingScripts([...SCRIPTS, anyFormat], "defender", 5, "ACHLD");
    expect(listed.map(({ id }) => id)).toEqual(["any"]);
  });

  it("are checked when a script loads", () => {
    const info = { id: "a", name: "A", role: "defender", waves: [1] };
    expect(checkMetadata({ ...info, formats: ["4Man"] }).formats).toEqual(["4Man"]);
    expect(checkMetadata(info).formats).toBeUndefined();
    expect(() => checkMetadata({ ...info, formats: ["Duo att"] })).toThrow(/formats/);
  });
});
