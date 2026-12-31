import { describe, expect, it } from "vitest";
import { presetWave } from "../../scripting/preset";
import { ScriptedGame, teamPlays } from "../../scripting/run/scripted-game";
import { preset } from "../catalog";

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

  // a first hit of 5 is a missed roll, so the attacker claw specs the 6s spawn and skips their next spec
  it.each([
    [3, ["2a fighter 5", "2a ranger 4", "main fighter 1", "main fighter 4"]],
    [18, ["2a fighter 5", "2a ranger 1", "main fighter 3", "main fighter 4"]],
  ])("claw specs a 6s spawn after a very low first hit on seed %i", (seed, specs) => {
    expect(egglessSpecs(seed)).toEqual(specs);
  });
});
