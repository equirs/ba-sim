import { describe, expect, it } from "vitest";
import { tile, type Tile } from "../../sim/tile";
import type { Hit } from "../../sim/penance/hits";
import { readableBars } from "./health-bars";

const hit = (tick: number): Hit => ({ amount: 1, tick, hitpoints: 50, style: "poison", by: null });
const npc = (name: string, at: Tile, from: Tile, hitOn: number | null) => ({
  name,
  position: at,
  previousPosition: from,
  hits: hitOn === null ? [] : [hit(hitOn)],
});

describe("readableBars", () => {
  const on = tile(46, 22);

  it("reads the drawn healer of a still stack and the last hidden one with a bar", () => {
    const stack = ["1", "2", "3", "4"].map((name) => npc(name, on, on, 100));
    const names = [...readableBars(stack, 102)].map(({ name }) => name);
    expect(names.sort()).toEqual(["1", "4"]);
  });

  it("reads every moving healer, and no bar 10 ticks after its last hit", () => {
    const moving = [npc("a", on, tile(46, 23), 100), npc("b", on, tile(46, 23), 100)];
    expect(readableBars(moving, 102).size).toBe(2);
    expect(readableBars(moving, 110).size).toBe(0);
  });

  it("reads a hidden one under a drawn healer without a bar", () => {
    const stack = [npc("1", on, on, null), npc("2", on, on, 100), npc("3", on, on, null)];
    expect([...readableBars(stack, 101)].map(({ name }) => name)).toEqual(["2"]);
  });
});
