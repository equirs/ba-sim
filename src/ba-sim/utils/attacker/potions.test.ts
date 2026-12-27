import { describe, expect, it } from "vitest";
import { play } from "../../../scripting/run/sweep";
import { presetWave } from "../../../scripting/preset";
import { PRESETS } from "../../../strategies/catalog";
import { waveTick } from "../../../sim/wave/schedule";

const TURN_NORTH = waveTick(6.0);

// the potions each attacker's boosts come from once the run-up ends
function boosts(wave: number, name: string, attackersPotted = false) {
  const preset = PRESETS.find((each) => each.wave === wave && each.name === name)!;
  const drunk: Record<string, { potions: string[]; hitpoints: number }> = {};
  play({ ...presetWave(preset), depth: 1, attackersPotted, seed: 1, maxTicks: TURN_NORTH }, [], (game) => {
    for (const { role, name: seat, player } of game.participants) {
      if (role === "attacker" && game.ticks === TURN_NORTH) {
        drunk[seat] = { potions: [...player.drunkOn.keys()], hitpoints: player.health.hitpoints };
      }
    }
  });
  return drunk;
}

const RANGING = "divine-ranging";
const SUPER_COMBAT = "divine-super-combat";

describe("the attackers' run-up", () => {
  it("drinks ranging and then super combat", () => {
    const both = { potions: [RANGING, SUPER_COMBAT], hitpoints: 79 };
    expect(boosts(9, "Standard")).toEqual({ "Main Attacker": both, "2nd Attacker": both });
  });

  it("drinks only ranging on wave 1", () => {
    const ranging = { potions: [RANGING], hitpoints: 89 };
    expect(boosts(1, "Standard")).toEqual({ "Main Attacker": ranging, "2nd Attacker": ranging });
  });

  it("drinks only super combat for the W2 Earlies main, who has no arrows", () => {
    expect(boosts(2, "Earlies")["Main Attacker"]!.potions).toEqual([SUPER_COMBAT]);
  });

  it("drinks nothing for attackers who start potted", () => {
    expect(boosts(9, "Standard", true)["Main Attacker"]!.hitpoints).toBe(99);
  });
});
