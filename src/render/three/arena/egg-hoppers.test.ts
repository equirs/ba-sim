import { describe, expect, it } from "vitest";
import { Cannon, MAX_LOADED_EGGS } from "../../../sim/cannon/cannon";
import { hopperState } from "./egg-hoppers";

describe("hopper state", () => {
  it("looks empty with no eggs, partly full with some, and full with every color at its limit", () => {
    const cannon = new Cannon();
    expect(hopperState(cannon)).toBe(0);
    cannon.load("green", 1);
    expect(hopperState(cannon)).toBe(1);
    cannon.load("green", MAX_LOADED_EGGS);
    cannon.load("red", MAX_LOADED_EGGS);
    expect(hopperState(cannon)).toBe(1);
    cannon.load("blue", MAX_LOADED_EGGS);
    expect(hopperState(cannon)).toBe(2);
  });
});
