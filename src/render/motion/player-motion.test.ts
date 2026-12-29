import { describe, expect, it } from "vitest";
import { InputQueue } from "../../sim/controller";
import { testGame } from "../../sim/test-game";
import { tile } from "../../sim/tile";
import { playerMotion } from "./player-motion";

// a main who runs from (20, 21) to (39, 21), drinking the shrink-me-quick on the first tick
function shrinkRun() {
  const { game } = testGame();
  const input = new InputQueue();
  const player = game.addPlayer(tile(18, 21), "attacker", input, { scroller: true });
  input.push({ type: "walk", target: tile(39, 21) });
  game.tick();
  input.push({ type: "drink", slot: player.inventory.slots.indexOf("shrink-me-quick") });
  const next = () => game.tick();
  next();
  return { game, player, next, motion: (progress: number) => playerMotion(player, game.ticks, progress) };
}

describe("a model held by the shrink", () => {
  it("stands where the drink started while the player runs on", () => {
    const { player, next, motion } = shrinkRun();
    for (let i = 0; i < 4; i++) {
      expect(motion(0.5)).toEqual({ at: { x: 20.5, y: 21.5 }, step: null, pace: 0 });
      next();
    }
    expect(player.position).toEqual(tile(30, 21));
  });

  it("then runs faster than the player until it catches up", () => {
    const { game, player, next, motion } = shrinkRun();
    const tiles: number[] = [];
    for (let i = 0; i < 10; i++) {
      tiles.push(Math.floor(motion(1).at.x));
      next();
    }
    expect(tiles).toEqual([20, 20, 20, 20, 23, 27, 31, 34, 38, 39]);
    expect(motion(1)).toEqual({ at: { x: 39.5, y: 21.5 }, step: null, pace: 0 });
    expect(player.position).toEqual(tile(39, 21));
    expect(game.ticks).toBe(12);
  });

  it("never jumps from one frame to the next", () => {
    const { next, motion } = shrinkRun();
    let last = motion(0).at.x;
    for (let frame = 1; frame < 360; frame++) {
      if (frame % 30 === 0) {
        next();
      }
      const { x } = motion((frame % 30) / 30).at;
      expect(x - last).toBeGreaterThanOrEqual(0);
      expect(x - last).toBeLessThan(0.13);
      last = x;
    }
  });
});
