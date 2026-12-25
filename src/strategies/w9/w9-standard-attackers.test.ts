import { describe, expect, it } from "vitest";
import { npcCanSee } from "../../sim/map/line-of-sight";
import { presetWave } from "../../sim/scripting/preset";
import { ScriptedGame, teamPlays } from "../../sim/scripting/scripted-game";
import { waveTick } from "../../sim/wave/schedule";
import { preset } from "../catalog";

const ATTACKERS = ["main attacker", "2nd attacker"] as const;

// the 6s fighter roams east while the attackers run up
const ROAMING_SEED = 1798222401844;

function playUntil(
  time: number,
  eachTick: (scripted: ScriptedGame) => void = () => {},
  seed = ROAMING_SEED,
): ScriptedGame {
  const team = presetWave(preset("Standard", 9));
  const options = { wave: 9, seed, hammerEquipped: true, defenderLevel: 5, runnerMovements: [] };
  const scripted = new ScriptedGame({ ...options, spawnCombatNpcs: true }, teamPlays(team), team.scrollOrder);
  while (scripted.game.ticks < waveTick(time)) {
    scripted.tick();
    eachTick(scripted);
  }
  scripted.dispose();
  return scripted;
}

describe("Standard wave 9's attackers", () => {
  it("stay out of the healer spawn's sight when the first call's healers spawn and pick", () => {
    const picks = [12.0, 18.0, 24.0].flatMap((spawn) => [waveTick(spawn), waveTick(spawn) + 1]);
    const seen: string[] = [];
    playUntil(25.2, (scripted) => {
      const { game } = scripted;
      const inSight = ATTACKERS.filter((seat) =>
        npcCanSee(game.map, game.layout.healerSpawn, scripted.playerOf(seat)!.position),
      );
      seen.push(...(picks.includes(game.ticks) ? inSight.map((seat) => `${seat} on ${game.ticks}`) : []));
    });
    expect(seen).toEqual([]);
  });

  it("click the 6s ranger by 7.8, then both tag the fighter roaming east, and the 2a goes on with the 12s ranger", () => {
    const scripted = playUntil(13.2);
    const targets = (seat: (typeof ATTACKERS)[number], from: number, to: number) =>
      [...scripted.commandsOf(seat)].flatMap(([tick, commands]) =>
        tick < waveTick(from) || tick > waveTick(to)
          ? []
          : commands.flatMap((c) =>
              c.type === "interact" && c.target.kind === "attack" ? [`${c.target.npc} ${c.target.id}`] : [],
            ),
      );
    for (const seat of ATTACKERS) {
      expect(targets(seat, 6.0, 7.8)).toEqual(["ranger 1"]);
      expect(targets(seat, 8.4, 10.8)).toEqual(["fighter 1"]);
    }
    expect(targets("2nd attacker", 12.6, 13.2)).toEqual(["ranger 2"]);
  });

  // on seed 10 an rp follows the main back
  it("have the main dark bow the 48s fighter before it enters the healer spawn's sight, with an rp in tow too", () => {
    const seen: number[] = [];
    let shotOn: number | null = null;
    playUntil(
      54.0,
      (scripted) => {
        const { game } = scripted;
        const main = scripted.playerOf("main attacker")!;
        const shot = main.appearance.animation;
        const fired = main.equipment.weapon === "dark-bow" && shot?.kind === "attack" && shot.tick === game.ticks;
        shotOn ??= fired ? game.ticks : null;
        if (
          shotOn === null &&
          game.ticks > waveTick(30) &&
          npcCanSee(game.map, game.layout.healerSpawn, main.position)
        ) {
          seen.push(game.ticks);
        }
      },
      10,
    );
    expect(shotOn).not.toBeNull();
    expect(seen).toEqual([]);
  });
});
