import { describe, expect, it } from "vitest";
import { playFixed, type FixedWave } from "../../scripting/run/play-fixed";
import { waveTick } from "../../sim/wave/schedule";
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

describe("earlies wave 2", () => {
  // the eggs drop 5 tiles from where coll waits
  it.each([
    { egg: "red", wanted: 2 },
    { egg: "green", wanted: 2 },
    { egg: "blue", wanted: 1 },
  ] as const)("takes $egg eggs from a 6s fighter that dies far from its spawn", ({ egg, wanted }) => {
    let bagged = 0;
    const { failures, waveEndTick } = playFixed(
      preset("Earlies", 2),
      { runners: "s", calls: { c: egg }, fighters: { 1: "(21,44)" } },
      (game, scripted) => {
        if (game.ticks <= waveTick(13.8)) {
          bagged = Math.max(bagged, scripted.playerOf("collector")!.eggBag.length);
        }
      },
    );
    expect(failures).toEqual([]);
    expect(bagged).toBe(wanted);
    expect(waveEndTick).toBe(waveTick(36.0));
  });
});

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
