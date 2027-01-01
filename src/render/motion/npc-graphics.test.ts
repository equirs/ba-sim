import { describe, expect, it } from "vitest";
import type { EggColor, EggFlight } from "../../sim/cannon/cannon";
import type { Game } from "../../sim/game";
import { Runner } from "../../sim/penance/runners/runner";
import { testGame } from "../../sim/test-game";
import { tile } from "../../sim/tile";
import { flightCycles } from "./egg-flights";
import { latestGraphicOn } from "./npc-graphics";

const LAUNCHER = tile(40, 34);
const CYCLES_PER_TICK = 30;

// a runner hit by an egg fired from the distance, on the tick the egg lands
function hitFrom(distance: number, color: EggColor): { game: Game; runner: Runner; shot: EggFlight } {
  const { game } = testGame({ spawnRunners: false, spawnHealers: false });
  const runner = new Runner(1, tile(LAUNCHER.x, LAUNCHER.y + distance), 5);
  game.runners.add(runner);
  game.cannon.load(color, 1);
  while (game.cannon.ready(color) === 0) {
    game.tick();
  }
  runner.previousPosition = runner.position = tile(LAUNCHER.x, LAUNCHER.y + distance);
  game.cannon.fire(game, { by: game.defender, from: LAUNCHER, color, at: "runner" });
  const shot = game.cannon.shots[0]!;
  while (game.ticks < shot.landsOn) {
    game.tick();
  }
  return { game, runner, shot };
}

describe("an npc's graphic", () => {
  it.each([
    { distance: 2, cycles: 10 },
    { distance: 4, cycles: 30 },
    { distance: 7, cycles: 15 },
  ])("shows a blue egg's smoke for $cycles cycles from $distance tiles, until the birds", ({ distance, cycles }) => {
    const { game, runner, shot } = hitFrom(distance, "blue");
    const birdsOn = latestGraphicOn(runner, game.cannon.shots);
    expect(birdsOn).toBe(runner.stun.landedOn);
    expect(birdsOn * CYCLES_PER_TICK - flightCycles(shot).end).toBe(cycles);
  });

  it("stays a green egg's smoke after it lands", () => {
    const { game, runner, shot } = hitFrom(2, "green");
    expect(latestGraphicOn(runner, game.cannon.shots)).toBe(shot.firedOn);
  });

  it("is never a red egg's, whose cloud is scenery", () => {
    const { game, runner } = hitFrom(2, "red");
    expect(latestGraphicOn(runner, game.cannon.shots)).toBe(-1);
  });
});
