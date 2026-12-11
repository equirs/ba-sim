import { describe, expect, it } from "vitest";
import { arenaLayout } from "../../sim/arena-layout";
import { npcCanSee } from "../../sim/map/line-of-sight";
import { waveSeconds, waveTick } from "../../sim/wave/schedule";
import { presetWave } from "../../sim/scripting/preset";
import { scriptOf } from "../../sim/scripting/script-info";
import { permutations, play, sweep, type SweepResult } from "../../sim/scripting/sweep";
import { typedTime } from "../../sim/scripting/module/strats/penance/wave-end";
import { EAST_OF_TRAP } from "../../sim/scripting/module/tiles";
import { chebyshev, sameTile, tile, type Tile } from "../../sim/tile";
import callerHealer from "../shared/caller-healer";
import { preset } from "../catalog";
import mainStallingWithCape from "./w5-cape-main";

const CAPE = preset("Cape");
const LAST_RUNNER = 5;
// the main's herblore cape holds the first call until then
const CAPE_END = 39.0;
// the healer spawn sees nothing south of this row
const SEEN_FROM_ROW = 30;
const cape = { ...presetWave(CAPE), attackersPotted: true };
// the runners' part of the strat, with a healer who only calls, since one chasing a healer can bump a runner
const results = sweep({ ...cape, scripts: { ...cape.scripts, healer: scriptOf(callerHealer) }, depth: 1 });
const unblocked = sweep({
  ...cape,
  scripts: { "main attacker": scriptOf(mainStallingWithCape), defender: cape.scripts.defender },
  depth: 1,
});

function slowestWithLast(direction: string, from = results): number {
  const last = (result: SweepResult) => result.movements.at(-1) === direction;
  return Math.max(
    ...from.filter(last).map((result) => (result.allDeadTick === null ? Infinity : waveSeconds(result.allDeadTick))),
  );
}

describe("cape wave 5", () => {
  it("kills every permutation with a last south runner by 45.0", () => {
    expect(slowestWithLast("s")).toBeLessThanOrEqual(45);
  });

  // the runner reaches the trap food two ticks after the multikill
  it("kills a last east runner by 46.2", () => {
    expect(slowestWithLast("e")).toBeLessThanOrEqual(46.2);
  });

  it("kills a last west runner blocked by the attacker by 46.2, as with a last east runner", () => {
    expect(slowestWithLast("w")).toBeLessThanOrEqual(46.2);
    expect(results.some((result) => result.notes.some((note) => note.label === "repaired the trap"))).toBe(false);
  });

  it("kills a last unblocked west runner by 49.8 with a repair after the multikill", () => {
    expect(slowestWithLast("w", unblocked)).toBeLessThanOrEqual(49.8);
  });

  it("keeps the attackers at x 26 or less, out of the healer spawn's sight, during the first call", () => {
    const stray: string[] = [];
    play({ ...cape, depth: 1 }, ["", "", "", "", "w"], (game) => {
      if (game.ticks >= waveTick(CAPE_END)) {
        return;
      }
      const attackers = game.participants.filter(({ role }) => role === "attacker");
      attackers.forEach(({ player: { position } }, i) => {
        const steppingOut = i === 1 && game.runners.byId(LAST_RUNNER) !== undefined;
        const uphill = position.y >= SEEN_FROM_ROW && position.x > 26;
        if (!steppingOut && (uphill || npcCanSee(game.map, game.layout.healerSpawn, position))) {
          stray.push(`attacker ${i} at ${position.x},${position.y} on tick ${game.ticks}`);
        }
      });
    });
    expect(stray).toEqual([]);
  });

  it("has the collector wait east of the trap, then move up to (46,41): at 19.8 for a swap, else at 23.4", () => {
    const check = (seed: number, movements: string[], moveUp: number) => {
      const tiles: Tile[] = [];
      const fortyFive = { ...presetWave(CAPE, { params: { healer: { fortyFive: true } } }), attackersPotted: true };
      play({ ...fortyFive, depth: 1, seed }, movements, (game) => {
        tiles.push(game.participants.find(({ role }) => role === "collector")!.player.position);
      });
      const arrival = tiles.findIndex((at) => sameTile(at, EAST_OF_TRAP));
      const left = tiles.findIndex((at, tick) => tick > arrival && !sameTile(at, EAST_OF_TRAP));
      expect(chebyshev(tiles[0]!, arenaLayout(5).startSlots[3]!)).toBeLessThanOrEqual(2);
      expect(arrival).toBeGreaterThan(0);
      // tiles[i] is where the collector stands after tick i + 1, and the move's click walks on the next tick
      expect(left).toBe(waveTick(moveUp));
      expect(sameTile(tiles.at(-1)!, tile(46, 41))).toBe(true);
    };
    check(1794348904962, ["s", "e", "s", "w", "w"], 19.8);
    check(1794351362832, ["s", "s", "s", "s", "s"], 23.4);
  });

  it("stays out of sight of the healer spawning at 12.0", () => {
    expect(results.flatMap((result) => result.notes).filter((note) => note.label.startsWith("seen"))).toEqual([]);
  });
});

describe("the cape's healer and main", () => {
  // the user's recordings, with potted attackers so the last fighters and rangers die by 45.0
  function recorded(seed: number, movements: string[], fortyFive = true) {
    const options = {
      ...presetWave(CAPE, { params: { healer: { fortyFive } } }),
      depth: 1,
      seed,
      attackersPotted: true,
    };
    const typedBy: Record<string, string[]> = {};
    const result = play(options, movements, (game) => {
      for (const { tick, from, channel, text } of game.messages) {
        const seat = game.participants.find(({ player }) => player === from)?.seat;
        if (tick === game.ticks && channel !== undefined && seat !== undefined) {
          (typedBy[seat] ??= []).push(`${waveSeconds(tick).toFixed(1)} ${text}`);
        }
      }
    });
    return { ...result, typed: typedBy.healer ?? [], typedBy };
  }

  it("ends the wave at 45.0 with the 45 code, with the end called once the healer's food is used up", () => {
    const result = recorded(1794351362832, ["s", "s", "s", "s", "s"]);
    expect(result.failures).toEqual([]);
    expect(result.waveEndTick).toBe(waveTick(45.0));
    expect(result.typed).toContain("37.2 45");
  });

  it("swaps the 6s's and 12s's foods when the 12s is on the healer, and kills every healer by 45.0", () => {
    const result = recorded(1794348904962, ["s", "e", "s", "w", "w"]);
    expect(result.notes.map(({ label }) => label)).toContain("the 12s is on the healer, so the 6s gets its foods");
    expect(Math.max(...result.healerDeathTicks.map((tick) => tick ?? Infinity))).toBe(waveTick(45.0));
  });

  it("studies Nuff's certificate at 44.4 for a last east runner, which ends the wave at 46.2", () => {
    const result = recorded(1794351362832, ["s", "s", "s", "s", "e"]);
    expect(result.deathTicks.at(-1)).toBe(waveTick(46.2));
    expect(result.waveEndTick).toBe(waveTick(46.2));
  });

  it("has the 2a call 46.2 for a last west runner it blocks, which the main ends the wave on with Nuff's", () => {
    const result = recorded(1794351362832, ["s", "s", "s", "s", "w"]);
    expect(result.typedBy["2nd attacker"]).toContain("36.6 46.2");
    expect(result.waveEndTick).toBe(waveTick(46.2));
  });

  it("has the healer skip its end call when the 2a called 46.2 and the healers die by then", () => {
    const result = recorded(1794351362832, ["s", "s", "s", "s", "w"]);
    expect(result.typed.filter((line) => /^\S+ \d+(\.\d)?$/.test(line))).toEqual([]);
  });

  it("has the 2a skip the 46.2 call with the 48 code, which the healer plays without alching", () => {
    const result = recorded(1794351362832, ["s", "s", "s", "s", "w"], false);
    expect(result.typedBy["2nd attacker"] ?? []).not.toContain("36.6 46.2");
    expect(result.waveEndTick).toBe(waveTick(48.0));
  });

  it("wields the called arrows on the run-up, and the main's herblore cape once the 24s ranger dies", () => {
    let arrowsOn: (number | null)[] = [null, null];
    let capeOn: number | null = null;
    play({ ...cape, depth: 1, seed: 1 }, ["s", "s", "s", "s", "s"], (game) => {
      const attackers = game.participants.filter(({ role }) => role === "attacker").map(({ player }) => player);
      arrowsOn = attackers.map((player, i) => arrowsOn[i] ?? (player.equipment.get("ammo") ? game.ticks : null));
      const cape = attackers[0]!.equipment.get("cape")?.kind === "herblore-cape";
      capeOn ??= cape ? game.ticks : null;
    });
    expect(arrowsOn.every((tick) => tick !== null && tick <= waveTick(5.4))).toBe(true);
    expect(capeOn).not.toBeNull();
    expect(capeOn!).toBeLessThanOrEqual(waveTick(27.6));
  });

  it.each([1, 2, 3])("has the 2a 1 south-west of the fighter spawn by 30.0 on seed %i", (seed) => {
    let at30: Tile | null = null;
    play({ ...cape, depth: 1, seed }, ["s", "s", "s", "s", "s"], (game) => {
      if (game.ticks === waveTick(30.0)) {
        at30 = game.participants.filter(({ role }) => role === "attacker")[1]!.player.position;
      }
    });
    expect(at30).toEqual(tile(23, 46));
  });

  it("types the healers' real end time, late ones too", () => {
    const wrong: string[] = [];
    for (const seed of [1, 2, 3, 4]) {
      for (const movements of permutations(5, 1).filter((_, i) => i % 9 === 0)) {
        const result = recorded(seed, movements);
        const last = Math.max(...result.healerDeathTicks.map((tick) => tick ?? Infinity));
        const typed = result.typed.find((line) => / \d+(\.\d)?$/.test(line))?.split(" ")[1];
        if (typed !== typedTime(last)) {
          wrong.push(`seed ${seed} ${movements.join(" ")}: typed ${typed}, ended ${typedTime(last)}`);
        }
      }
    }
    expect(wrong).toEqual([]);
  });

  it("ends the wave at 48.0 with the 48 code, as the main forces the check on the healer's call", () => {
    const result = recorded(1794794312840, ["w", "s", "s", "s", "s"], false);
    expect(result.typed).toContain("39.6 48");
    expect(result.waveEndTick).toBe(waveTick(48.0));
  });
});
