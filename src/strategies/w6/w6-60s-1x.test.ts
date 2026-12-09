import { describe, expect, it } from "vitest";
import type { Game } from "../../sim/game";
import { presetWave } from "../../sim/scripting/preset";
import { play } from "../../sim/scripting/sweep";
import { waveTick } from "../../sim/wave/schedule";
import { preset } from "../catalog";

const options = { ...presetWave(preset("60s")), depth: 1, maxTicks: 220, attackersPotted: true };
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];

// the role of the player a healer follows on a tick
function followedRole(game: Game, id: number): string | null {
  const target = game.healers.list.find((healer) => healer.id === id)?.target;
  if (target?.kind !== "player") {
    return null;
  }
  return game.participants.find(({ player }) => player === target.player)?.role ?? null;
}

describe("60s wave 6 1x code", () => {
  it("delays the Stock-Up a tick, so the defender lures the 6s", () => {
    for (const seed of SEEDS) {
      let role: string | null = null;
      play({ ...options, seed }, [], (game) => {
        role = game.ticks === waveTick(9.0) ? followedRole(game, 1) : role;
      });
      expect(role).toBe("defender");
    }
  });

  it("keeps the healer player out of the 42s's sight on its spawn", () => {
    for (const seed of SEEDS) {
      let role: string | null = null;
      play({ ...options, seed }, [], (game) => {
        role = game.ticks === waveTick(42.6) ? followedRole(game, 5) : role;
      });
      expect(role).not.toBe("healer");
    }
  });

  it("always calls rp", () => {
    let called = false;
    play({ ...options, seed: 1 }, [], (game) => {
      called ||= game.messages.some(({ text }) => text.toLowerCase() === "rp");
    });
    expect(called).toBe(true);
  });
});
