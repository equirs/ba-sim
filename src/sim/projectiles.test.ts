import { describe, expect, it } from "vitest";
import { arrowProjectile, darkBowProjectiles, msbSpecProjectiles, venatorProjectiles } from "./projectiles";
import { tile, type Tile } from "./tile";

const at = (position: Tile) => ({ position, previousPosition: position });
const shot = (distance: number) => ({ from: tile(20, 40), target: at(tile(20 + distance, 40)), distance, tick: 10 });
const cycles = ({ startCycle, endCycle }: { startCycle: number; endCycle: number }) => [startCycle, endCycle];

describe("projectiles", () => {
  it("fly arrows from 41 cycles into the attack tick for 5 + 5 cycles a tile", () => {
    expect(cycles(arrowProjectile("field-arrow", shot(6)))).toEqual([341, 376]);
    expect(cycles(arrowProjectile("ranger-arrow", shot(1)))).toEqual([341, 351]);
  });

  it("fly the dark bow's second arrow for 14 + 10 cycles a tile", () => {
    expect(darkBowProjectiles("barbed-arrow", shot(9), 2).map(cycles)).toEqual([
      [341, 391],
      [341, 445],
    ]);
    expect(darkBowProjectiles("barbed-arrow", shot(9), 1)).toHaveLength(1);
  });

  it("start the msb spec's arrows 30 cycles apart, as logged from 1 tile", () => {
    expect(msbSpecProjectiles(shot(1), 2).map(cycles)).toEqual([
      [320, 333],
      [350, 353],
    ]);
  });

  it("bounce the venator's arrow from each npc it reaches as the last flight ends", () => {
    const [arrow, first, second] = venatorProjectiles(shot(6), [at(tile(27, 41)), at(tile(28, 42))]);
    expect(cycles(arrow!)).toEqual([331, 358]);
    expect(cycles(first!)).toEqual([358, 373]);
    expect(first!.from).toEqual(tile(26, 40));
    expect(cycles(second!)).toEqual([373, 388]);
    expect(second!.from).toEqual(tile(27, 41));
  });
});
