import { describe, expect, it } from "vitest";
import { testGame } from "../../sim/test-game";
import { tile } from "../../sim/tile";
import { blowsOn } from "./blows";

const still = (x: number, y: number) => ({ position: tile(x, y), previousPosition: tile(x, y) });
const cyclesOf = ({ tick, delay }: { tick: number; delay: number }) => [tick, Math.round(delay * 30)];

describe("blows", () => {
  it("land with each projectile, on the npcs a venator arrow bounces to as well", () => {
    const { game } = testGame();
    const [target, first, second] = [still(24, 46), still(25, 46), still(26, 46)];
    const shot = { by: game.defender, from: tile(24, 40), target, distance: 6, tick: 3 };
    game.shots.push({ ...shot, kind: "venator", bounces: [first, second] });
    // 31 cycles and then 27 of flight, and 15 for each bounce
    expect([target, first, second].map((npc) => blowsOn(game, npc).map(cyclesOf))).toEqual([
      [[3, 58]],
      [[3, 73]],
      [[3, 88]],
    ]);
  });

  it("include those of the tick last played, oldest first", () => {
    const { game } = testGame();
    const target = still(24, 46);
    const shot = { by: game.defender, from: tile(24, 45), target, distance: 1, kind: "dart" } as const;
    game.shots.push({ ...shot, tick: 1 });
    expect(blowsOn(game, target).map(({ tick }) => tick)).toEqual([1]);
    game.tick();
    game.shots.push({ ...shot, tick: 3 }, { ...shot, tick: 2 });
    expect(blowsOn(game, target).map(({ tick }) => tick)).toEqual([1, 2, 3]);
  });
});
