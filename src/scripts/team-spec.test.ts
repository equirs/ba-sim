import { describe, expect, it } from "vitest";
import { presetWave } from "../sim/scripting/preset";
import { preset } from "../strategies/catalog";
import { teamOf } from "./team-spec";

describe("teamOf", () => {
  it("plans the healer code the healer seat's script plays, as a preset's team does", () => {
    const blue = preset("Blue");
    const healer = blue.seats.healer!;
    const team = teamOf(blue.scrollOrder, [{ seat: "healer", info: healer.script, params: healer.params ?? {} }]);
    expect(team.healerPlan).not.toBeNull();
    expect(team.healerPlan).toEqual(presetWave(blue).healerPlan);
  });
});
