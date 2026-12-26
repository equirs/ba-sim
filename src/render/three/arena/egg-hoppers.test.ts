import { describe, expect, it } from "vitest";
import { Cannon } from "../../../sim/cannon/cannon";
import { HOPPER_CAP } from "../../../sim/scripting/module/mechanics";
import { hopperState } from "./egg-hoppers";

describe("hopper state", () => {
  it("looks empty with no eggs, partly full with some, and full with every color at its limit", () => {
    const cannon = new Cannon();
    expect(hopperState(cannon)).toBe(0);
    cannon.load("green", 1);
    expect(hopperState(cannon)).toBe(1);
    cannon.load("green", HOPPER_CAP);
    cannon.load("red", HOPPER_CAP);
    expect(hopperState(cannon)).toBe(1);
    cannon.load("blue", HOPPER_CAP);
    expect(hopperState(cannon)).toBe(2);
  });
});
