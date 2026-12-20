import { describe, expect, it } from "vitest";
import { HEALER_SCENARIOS } from "../../sim/penance/healers/healer-control";
import type { EggItem } from "../../sim/items/items";
import { waveTick } from "../../sim/wave/schedule";
import { presetWave } from "../../sim/scripting/preset";
import { FORCE_NOTE } from "../../sim/scripting/module/strats/healer/runner-heals";
import { ScriptedGame, teamPlays } from "../../sim/scripting/scripted-game";
import { play, sweep } from "../../sim/scripting/sweep";
import { preset } from "../catalog";

describe("earlies wave 2", () => {
  const options = { ...presetWave(preset("Earlies")), depth: 1, maxTicks: 100, attackersPotted: true };

  const eggs = ["red-egg", "green-egg", "blue-egg"] as const satisfies readonly EggItem[];
  const cases = eggs.flatMap((egg) =>
    Object.entries(HEALER_SCENARIOS).map(([name, control]) => [egg, name, control] as const),
  );

  it.each(cases)(
    "ends at 36.0 on a %s call, for every first movement, with %s healers",
    (egg, _, healerControl) => {
      for (let seed = 1; seed <= 4; seed++) {
        for (const result of sweep({ ...options, seed, healerControl, forcedCalls: { collector: [egg] } })) {
          expect(result.failures).toEqual([]);
          // a healer's spray can heal the green's runner before 30.0, and the main forces its later death (user)
          const forced = result.notes.some(({ label }) => label === FORCE_NOTE);
          const end = result.waveEndTick ?? Infinity;
          expect(end).toBeGreaterThanOrEqual(waveTick(36.0));
          expect(end).toBeLessThanOrEqual(waveTick(forced ? 39.0 : 36.0));
        }
      }
      // sweeps take a few seconds, more under a full run's load
    },
    30_000,
  );
});

// the claw specs of a W2 Eggless wave on the seed, as "<attacker> <kind> <spawn order>"
function egglessSpecs(seed: number): string[] {
  const team = presetWave(preset("Eggless", 2));
  const options = {
    wave: 2,
    seed,
    hammerEquipped: true,
    defenderLevel: 5,
    runnerMovements: [],
    spawnCombatNpcs: true,
    attackersPotted: true,
  };
  const scripted = new ScriptedGame(options, teamPlays(team), team.scrollOrder);
  const attackers = [
    ["main", scripted.playerOf("main attacker")!],
    ["2a", scripted.playerOf("2nd attacker")!],
  ] as const;
  const specs: string[] = [];
  while (scripted.game.waveEndTick === null && scripted.game.ticks < 100) {
    scripted.tick();
    for (const [name, { appearance, interaction }] of attackers) {
      const { animation } = appearance;
      const specced = animation?.kind === "spec" && animation.tick === scripted.game.ticks;
      if (specced && interaction?.kind === "attack") {
        specs.push(`${name} ${interaction.npc} ${interaction.id}`);
      }
    }
  }
  scripted.dispose();
  return specs.sort();
}

describe("eggless wave 2", () => {
  // seed 1's first runner goes south, which moves the later spawns
  it.each([1, 4])("claw specs the 18s, 24s and 30s fighters and the 24s ranger on seed %i", (seed) => {
    expect(egglessSpecs(seed)).toEqual(["2a fighter 5", "2a ranger 4", "main fighter 3", "main fighter 4"]);
  });

  // a first hit of 5 is a missed roll, so the attacker claw specs the 6s spawn and skips their next spec (user)
  it.each([
    [2, ["2a fighter 5", "2a ranger 4", "main fighter 1", "main fighter 4"]],
    [18, ["2a fighter 5", "2a ranger 1", "main fighter 3", "main fighter 4"]],
  ])("claw specs a 6s spawn after a very low first hit on seed %i", (seed, specs) => {
    expect(egglessSpecs(seed)).toEqual(specs);
  });

  // the attackers kill the 6s fighter in time for the 18s one to spawn. On seed 69 the main leaves the 6s ranger to the
  // 2a for it (user)
  it.each([1797723919219, 69])("ends at 40.2 on seed %i", (seed) => {
    const result = play(
      { ...presetWave(preset("Eggless", 2)), depth: 1, maxTicks: 100, attackersPotted: true, seed },
      [],
    );
    expect(result.failures).toEqual([]);
    expect(result.waveEndTick).toBe(waveTick(40.2));
  });

  // the defender handles west runners itself: Henke's relure for the 6s, and a tick's block for the 12s and 24s
  const idle = { ...presetWave(preset("Eggless", 2), { params: { collector: { idle: true } } }), depth: 1 };
  it.each([
    [1797015223499, "w w w", 40.2],
    [1, "s w w", 37.8],
  ])("ends on time with an idle collector on seed %i with %s runners", (seed, moves, end) => {
    const result = play({ ...idle, maxTicks: 100, attackersPotted: true, seed }, moves.split(" "));
    expect(result.failures).toEqual([]);
    expect(result.waveEndTick).toBe(waveTick(end));
  });
});
