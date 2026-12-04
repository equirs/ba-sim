import { describe, expect, it } from "vitest";
import { arenaLayout } from "../../sim/arena-layout";
import type { Game } from "../../sim/game";
import { npcCanSee } from "../../sim/map/line-of-sight";
import { waveSeconds, waveTick } from "../../sim/wave/schedule";
import { presetWave } from "../../sim/scripting/preset";
import { scriptOf } from "../../sim/scripting/script-info";
import { permutations, play, sweep, type SweepResult } from "../../sim/scripting/sweep";
import { typedTime } from "../../sim/scripting/module/strats/penance/wave-end";
import { EAST_OF_TRAP, HENKE_MAINSTACK, SHIR_MAINSTACK } from "../../sim/scripting/module/tiles";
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

  it("ends the wave at 45.0 with the 45 code", () => {
    const result = recorded(1794351362832, ["s", "s", "s", "s", "s"]);
    expect(result.failures).toEqual([]);
    expect(result.waveEndTick).toBe(waveTick(45.0));
    expect(result.typed).toContain("39.6 45");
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

describe("W5 No X", () => {
  const options = { ...presetWave(preset("No X", 5)), depth: 1, maxTicks: 220, attackersPotted: true };
  // the seed and movements of the recording this came from
  const recorded = { ...options, seed: 1793843797913 };

  // a 51.0 takes good rng, so the seed only has to pass
  it("ends by 54.0 on its recorded seed and movements", () => {
    const result = play(recorded, ["ss", "ss", "s", "e", "s"]);
    expect(result.failures).toEqual([]);
    expect(result.allDeadTick).toBe(waveTick(45.0));
    expect(result.waveEndTick).toBeLessThanOrEqual(waveTick(54.0));
  });

  it.each([
    { name: "two east-like runners break the trap early", movements: ["e", "s", "s", "s", "s"] },
    { name: "a late runner misses the 42.0 multikill", movements: ["s", "s", "s", "s", "e"] },
    { name: "no runner has died by 30.0", movements: ["w", "w", "s", "s", "s"] },
  ])("kills every runner by 54.0 when $name", ({ movements }) => {
    const result = play({ ...options, seed: 1 }, movements);
    expect(result.allDeadTick).toBeLessThanOrEqual(waveTick(54.0));
  });

  it("fake multis at 36.0 when a runner died by 30.0, and reaches the egg launcher sooner", () => {
    let at43: Tile = tile(0, 0);
    const result = play({ ...options, seed: 1 }, ["s", "s", "s", "s", "s"], (game) => {
      if (game.ticks === waveTick(43.2)) {
        at43 = game.defender.position;
      }
    });
    expect(result.notes.map((note) => note.label)).toContain("fake multi, then the egg launcher");
    expect(sameTile(at43, tile(40, 33))).toBe(true);
    expect(result.allDeadTick).toBeLessThanOrEqual(waveTick(54.0));
  });

  it.each([
    { name: "the fourth runner moved east", movements: ["ss", "s", "s", "e", "s"] },
    { name: "the third runner is still bound for the mainstack", movements: ["sw", "e", "s", "s", "s"] },
  ])("multikills instead of a fake multi when $name", ({ movements }) => {
    const result = play({ ...options, seed: 1 }, movements);
    expect(result.notes.map((note) => note.label)).not.toContain("fake multi, then the egg launcher");
    expect(result.allDeadTick).toBeLessThanOrEqual(waveTick(54.0));
  });

  it("fake multis with two runners off the food at 36.0", () => {
    const result = play({ ...options, seed: 1 }, ["s", "s", "s", "w", "s"]);
    expect(result.notes.map((note) => note.label)).toContain("fake multi, then the egg launcher");
    expect(result.allDeadTick).toBeLessThanOrEqual(waveTick(54.0));
  });

  it("holds the multikill until 54.0 for a last runner that spawns late and goes west", () => {
    const result = play({ ...options, seed: 1 }, ["sw", "ws", "s", "s", "w"]);
    expect(result.notes.map((note) => note.label)).toContain("multikilled at 54.0 for a runner that came late");
    expect(result.allDeadTick).toBe(waveTick(57.0));
    // no "51p" while the multikill waits, so no max cape moves the check to 57.0 (user)
    expect(result.waveEndTick).toBe(waveTick(60.0));
  });

  it("drops a Henke mainstack for a first runner that goes west and south", () => {
    let mainstack = 0;
    let shir = 0;
    play({ ...options, seed: 1 }, ["ws", "s", "s", "s", "s"], (game) => {
      if (game.ticks === waveTick(18.0)) {
        mainstack = game.ground.at(HENKE_MAINSTACK).length;
        shir = game.ground.at(SHIR_MAINSTACK).length;
      }
    });
    expect(mainstack).toBeGreaterThan(0);
    expect(shir).toBe(0);
  });

  it("blocks a second runner's west crash so it stops short of the cannon and joins the fake multi", () => {
    let at30: Tile = tile(0, 0);
    const result = play({ ...options, seed: 1 }, ["ss", "sw", "s", "s", "s"], (game) => {
      if (game.ticks === waveTick(30.0)) {
        at30 = game.runners.byId(2)!.position;
      }
    });
    const labels = result.notes.map((note) => note.label);
    expect(labels).toContain("blocked the second runner's west crash");
    expect(labels).toContain("fake multi, then the egg launcher");
    expect(sameTile(at30, tile(39, 36))).toBe(true);
    expect(result.waveEndTick).toBeLessThanOrEqual(waveTick(54.0));
  });

  it.each(["ss", "se"])("walks on when the second runner's crash roll is %s", (second) => {
    const result = play({ ...options, seed: 1 }, ["ss", second, "s", "s", "s"]);
    expect(result.notes.map((note) => note.label)).not.toContain("blocked the second runner's west crash");
  });

  it("holds the healer on the defender's trap food tile until the defender steps off, so runners can't phase through", () => {
    // seed 28: the defender holds the trap food with runners left until 48.6. Sweeps never leave the healer there, so
    // this puts it there, as a feed on a healer standing on the trap did (seed 1795974815882 before the overkill rule)
    let phasedOnTheTrap = false;
    let healerLeftOn = 0;
    const result = play({ ...options, seed: 28 }, [], (game) => {
      const healer = game.participants.find(({ role }) => role === "healer")!.player;
      if (game.ticks === waveTick(46.2)) {
        healer.position = tile(45, 35);
      }
      phasedOnTheTrap ||= sameTile(game.defender.position, tile(45, 35)) && game.defender.phased;
      if (healerLeftOn === 0 && game.ticks > waveTick(46.2) && !sameTile(healer.position, tile(45, 35))) {
        healerLeftOn = game.ticks;
      }
    });
    expect(phasedOnTheTrap).toBe(false);
    expect(healerLeftOn).toBeGreaterThan(waveTick(48.6));
    expect(result.waveEndTick).toBe(waveTick(54.0));
  });

  it("feeds the 24s at 30.0 when it chases a defender who stopped to block", () => {
    const result = play({ ...options, seed: 2 }, ["ss", "sw", "s", "s", "s"]);
    expect(result.notes.map((note) => note.label)).not.toContain(
      "missed the 30.0 food, so the 24s took a second call food",
    );
    expect(result.waveEndTick).toBeLessThanOrEqual(waveTick(54.0));
  });

  // sweeps never miss the 30.0 food, so this moves the 24s out of reach just before it lands
  function missThirtyFood(game: Game): void {
    if (game.ticks === waveTick(29.4)) {
      const healer = game.healers.list.find(({ id }) => id === 4)!;
      healer.position = tile(healer.position.x - 3, healer.position.y);
    }
  }

  it("gives the 24s a second call food after missing the 30.0 food, which the reds still bring in by 54.0", () => {
    const first = { ...options, seed: 4, pidOrder: "scroller-first" } as const;
    const result = play(first, ["s", "s", "s", "s", "s"], missThirtyFood);
    expect(result.notes.map((note) => note.label)).toContain(
      "missed the 30.0 food, so the 24s took a second call food",
    );
    expect(result.waveEndTick).toBeLessThanOrEqual(waveTick(54.0));
  });

  it("lands a missed 30.0 food at 30.6 when the healer acts before the scroller, ending by 54.0", () => {
    const last = { ...options, seed: 1, pidOrder: "scroller-last" } as const;
    const result = play(last, ["s", "s", "s", "s", "s"], missThirtyFood);
    expect(result.notes.map((note) => note.label)).toContain("landed the 24s's last first call food at 30.6");
    expect(result.waveEndTick).toBeLessThanOrEqual(waveTick(54.0));
  });

  it("uses a code's food on the live call, whichever it is", () => {
    for (let seed = 1; seed <= 6; seed++) {
      const result = play({ ...options, seed }, ["s", "s", "s", "s", "s"]);
      expect(result.failures).toEqual([]);
      expect(result.healerDeathTicks.every((tick) => tick !== null)).toBe(true);
    }
  });
});
