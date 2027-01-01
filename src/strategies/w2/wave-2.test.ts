import { describe, expect, it } from "vitest";
import { playFixed, type FixedWave } from "../../scripting/run/play-fixed";
import { preset } from "../catalog";

const ATTACKERS = [
  { name: "main", seat: "main attacker" },
  { name: "2a", seat: "2nd attacker" },
] as const;

/** The claw specs of a W2 Eggless wave, as "<attacker> <kind> <spawn order>". */
function egglessSpecs(fixed: FixedWave): string[] {
  const specs: string[] = [];
  playFixed(preset("Eggless", 2), fixed, (game, scripted) => {
    for (const { name, seat } of ATTACKERS) {
      const { appearance, interaction } = scripted.playerOf(seat)!;
      const specced = appearance.animation?.kind === "spec" && appearance.animation.tick === game.ticks;
      if (specced && interaction?.kind === "attack") {
        specs.push(`${name} ${interaction.npc} ${interaction.id}`);
      }
    }
  });
  return specs.sort();
}

describe("eggless wave 2", () => {
  // a south first runner moves the later spawns
  it.each(["s", "e"])("claw specs the 18s, 24s and 30s fighters and the 24s ranger on a first runner %s", (runners) => {
    expect(egglessSpecs({ runners })).toEqual(["2a fighter 5", "2a ranger 4", "main fighter 3", "main fighter 4"]);
  });

  // the spec costs the energy for the attacker's next one
  it.each([
    { spawn: "fighter", misses: "f1", specs: ["2a fighter 5", "2a ranger 4", "main fighter 1", "main fighter 4"] },
    { spawn: "ranger", misses: "r1", specs: ["2a fighter 5", "2a ranger 1", "main fighter 3", "main fighter 4"] },
  ])("claw specs the 6s $spawn after a first hit that missed", ({ misses, specs }) => {
    expect(egglessSpecs({ runners: "e", misses })).toEqual(specs);
  });
});
