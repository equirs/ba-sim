import { describe, expect, it } from "vitest";
import type { PlayerApi, StallName, Tile } from "../../core/api";
import { heldCapes } from "./stalls";

// a player on (20, 20) who can start the stalls, north of a wall on the row
function holding(stalls: readonly StallName[], wallY = 0): PlayerApi {
  const me = { position: { x: 20, y: 20 }, canStall: (name: StallName) => stalls.includes(name) };
  return { me, game: { isWalkable: ({ y }: Tile) => y > wallY } } as unknown as PlayerApi;
}

describe("heldCapes", () => {
  it("lists only capes, shortest stall first", () => {
    const player = holding(["cooking-cape", "shrink", "max-cape", "strength-cape"]);
    expect(heldCapes(player)).toEqual(["max-cape", "strength-cape", "cooking-cape"]);
  });

  it("leaves out the achievement cape without 2 clear tiles to the south", () => {
    expect(heldCapes(holding(["achievement-cape"], 17))).toEqual(["achievement-cape"]);
    expect(heldCapes(holding(["achievement-cape"], 18))).toEqual([]);
  });
});
