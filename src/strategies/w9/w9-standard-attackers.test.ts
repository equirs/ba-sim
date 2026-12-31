import { describe, expect, it } from "vitest";
import { playFixed } from "../../scripting/run/play-fixed";
import type { ScriptedGame } from "../../scripting/run/scripted-game";
import { npcCanSee } from "../../sim/map/line-of-sight";
import { waveTick } from "../../sim/wave/schedule";
import { preset } from "../catalog";

const STANDARD = preset("Standard", 9);
const ATTACKERS = ["main attacker", "2nd attacker"] as const;

describe("Standard wave 9's attackers", () => {
  // the 6s fighter wanders off and targets the healer
  it("stay out of the healer spawn's sight when the first call's healers spawn and pick", () => {
    const picks = [12.0, 18.0, 24.0].flatMap((spawn) => [waveTick(spawn), waveTick(spawn) + 1]);
    const seen: string[] = [];
    playFixed(STANDARD, { fighters: { 1: "(57,81) h" }, until: 25.2 }, (game, scripted) => {
      const inSight = ATTACKERS.filter((seat) =>
        npcCanSee(game.map, game.layout.healerSpawn, scripted.playerOf(seat)!.position),
      );
      seen.push(...(picks.includes(game.ticks) ? inSight.map((seat) => `${seat} on ${game.ticks}`) : []));
    });
    expect(seen).toEqual([]);
  });

  it("click the 6s ranger by 7.8, then both tag the fighter roaming east, and the 2a goes on with the 12s ranger", () => {
    let played: ScriptedGame | null = null;
    playFixed(STANDARD, { fighters: { 1: "(45,45)" }, until: 13.2 }, (_, scripted) => {
      played = scripted;
    });
    const targets = (seat: (typeof ATTACKERS)[number], from: number, to: number) => {
      const clicks = [...played!.commandsOf(seat)].flatMap(([tick, commands]) =>
        tick < waveTick(from) || tick > waveTick(to)
          ? []
          : commands.flatMap((c) =>
              c.type === "interact" && c.target.kind === "attack" ? [`${c.target.npc} ${c.target.id}`] : [],
            ),
      );
      return [...new Set(clicks)];
    };
    for (const seat of ATTACKERS) {
      expect(targets(seat, 6.0, 7.8)).toEqual(["ranger 1"]);
      expect(targets(seat, 8.4, 10.8)).toEqual(["fighter 1"]);
    }
    expect(targets("2nd attacker", 12.6, 13.2)).toEqual(["ranger 2"]);
  });

  it("have the main dark bow the 48s fighter before it enters the healer spawn's sight, with an rp in tow too", () => {
    const seen: number[] = [];
    let shotOn: number | null = null;
    let followed = false;
    const fixed = {
      runners: "sw",
      healers: { 2: "h 20.4(1,86) (24,8) 1 d (-15,68) 4 m" },
      fighters: { 6: "(69,11)" },
      until: 54.0,
    };
    playFixed(STANDARD, fixed, (game, scripted) => {
      const main = scripted.playerOf("main attacker")!;
      const shot = main.appearance.animation;
      const fired = main.equipment.weapon === "dark-bow" && shot?.kind === "attack" && shot.tick === game.ticks;
      shotOn ??= fired ? game.ticks : null;
      if (shotOn === null && game.ticks > waveTick(30.0)) {
        followed ||= game.healers.list.some(({ target }) => target?.kind === "player" && target.player === main);
        seen.push(...(npcCanSee(game.map, game.layout.healerSpawn, main.position) ? [game.ticks] : []));
      }
    });
    expect(shotOn).not.toBeNull();
    expect(followed).toBe(true);
    expect(seen).toEqual([]);
  });
});
