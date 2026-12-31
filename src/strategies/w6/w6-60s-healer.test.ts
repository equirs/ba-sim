import { describe, expect, it } from "vitest";
import { defenderScript } from "../../ba-sim/core/scripts";
import { presetWave } from "../../scripting/preset";
import { playFixed, type FixedWave } from "../../scripting/run/play-fixed";
import { scriptOf } from "../../scripting/script-info";
import type { Game } from "../../sim/game";
import { npcCanSee } from "../../sim/map/line-of-sight";
import type { Tile } from "../../sim/tile";
import { waveTick } from "../../sim/wave/schedule";
import { preset } from "../catalog";

const ONE_X = presetWave(preset("60s"));
const TWO_X = presetWave(preset("60s"), { params: { healer: { twoX: true } } });

const healerById = (game: Game, id: number) => game.healers.list.find((healer) => healer.id === id);

/** Returns the ticks each healer's foods landed on, by healer, for the team's wave. */
function landings(fixed: FixedWave): Map<number, number[]> {
  const landed = new Map<number, number[]>();
  playFixed(TWO_X, fixed, (game) => {
    for (const { id, foodsEaten } of game.healers.list) {
      const before = landed.get(id) ?? [];
      landed.set(id, foodsEaten > before.length ? [...before, game.ticks] : before);
    }
  });
  return landed;
}

describe("60s wave 6 healer's first call", () => {
  it.each(["m", "w"])("lands the 6s's last food at or after 18.0, and before the 18s's first, on %s", (h) => {
    const foods = landings({ calls: { h }, until: 25.2 });
    expect(foods.get(1)).toHaveLength(3);
    expect(foods.get(1)![2]).toBeGreaterThanOrEqual(waveTick(18.0));
    expect(foods.get(3)![0]).toBeGreaterThan(foods.get(1)![2]!);
  });

  it("feeds the 6s 4 at once on tofu and clicks the 12s straight after, in its first 5 ticks", () => {
    const foods = landings({ calls: { h: "t" }, until: 18.0 });
    expect(foods.get(1)).toHaveLength(4);
    expect(foods.get(1)![3]).toBeLessThan(waveTick(14.4));
    expect(foods.get(2)![0]).toBeLessThanOrEqual(waveTick(15.0));
  });

  it("feeds the 6s and 12s before the restock, so the 42s and 48s spawn on time", () => {
    const spawnedOn = new Map<number, number>();
    const foods = new Map<number, number>();
    playFixed(TWO_X, { calls: { h: "w" }, until: 48.6 }, (game) => {
      for (const healer of game.healers.list) {
        spawnedOn.set(healer.id, healer.spawnedOn);
        foods.set(healer.id, game.ticks <= waveTick(28.2) ? healer.foodsEaten : foods.get(healer.id)!);
      }
    });
    expect([foods.get(1), foods.get(2)]).toEqual([3, 5]);
    expect([spawnedOn.get(5), spawnedOn.get(6)]).toEqual([42.0, 48.0].map(waveTick));
  });

  it("leaves a 12s that roams off in time for the 18s's first food", () => {
    const [first] = landings({ healers: { 2: "h (11,11)" }, until: 27.0 }).get(3)!;
    expect(first).toBe(waveTick(19.8));
  });
});

describe("60s wave 6 healer's second call", () => {
  it("leaves the dispenser with at least 22 of the call", () => {
    let most = 0;
    playFixed(TWO_X, { until: 48.0 }, (game, scripted) => {
      const held = scripted.playerOf("healer")!.inventory.count(game.poisonCall);
      most = game.ticks >= waveTick(40.2) ? Math.max(most, held) : most;
    });
    expect(most).toBeGreaterThanOrEqual(22);
  });

  // clicking the 42s on the way takes a tick longer
  it("walks straight to the block by 45.0, and lands the 42s's first food from there at 46.2", () => {
    const spots = new Map<number, Tile>();
    const foods = landings({ until: 48.0 });
    playFixed(TWO_X, { until: 48.0 }, (game, scripted) => {
      spots.set(game.ticks, scripted.playerOf("healer")!.position);
    });
    expect(foods.get(5)![0]).toBe(waveTick(46.2));
    for (const time of [45.0, 45.6, 46.2]) {
      expect(spots.get(waveTick(time))).toEqual({ x: 46, y: 39 });
    }
  });

  it("waits at (45,41) for healers spawning at 48.0 and 54.0, and steps north when the first isn't on them", () => {
    const spots = new Map<number, Tile>();
    const spawnedOn = new Map<number, number>();
    const result = playFixed(TWO_X, { healers: { 5: "d" } }, (game, scripted) => {
      spots.set(game.ticks, scripted.playerOf("healer")!.position);
      game.healers.list.forEach((healer) => spawnedOn.set(healer.id, healer.spawnedOn));
      if (game.ticks === waveTick(38.4)) {
        // leaves the 12s alive at 42.0, which pushes the last two spawns back
        healerById(game, 2)!.hitpoints += 8;
      }
    });
    expect([spawnedOn.get(5), spawnedOn.get(6)]).toEqual([48.0, 54.0].map(waveTick));
    expect(spots.get(waveTick(48.0))).toEqual({ x: 45, y: 41 });
    expect(spots.get(waveTick(54.0))).toEqual({ x: 45, y: 42 });
    expect(result.healersDeadTick).not.toBeNull();
  });

  // a defender who only makes calls leaves the 42s spawning late
  it("feeds the 42s and 48s before any rp, even when they spawn late", () => {
    const callsOnly = defenderScript({
      id: "calls-only",
      name: "Calls only",
      role: "defender",
      waves: [6],
      *run(d) {
        d.keepCalling();
        yield* d.waitUntilTime(600);
      },
    });
    const team = { ...TWO_X, scripts: { ...TWO_X.scripts, defender: scriptOf(callsOnly) } };
    const eaten = new Map<number, number>();
    const earlyRps: string[] = [];
    let lastFoods = 0;
    playFixed(team, { until: 60.6 }, (game) => {
      const lastAlive = game.healers.deathTicks().slice(4).includes(null);
      for (const { id, foodsEaten } of game.healers.list) {
        const ate = foodsEaten > (eaten.get(id) ?? 0) && game.ticks >= waveTick(45.0) && lastAlive;
        eaten.set(id, foodsEaten);
        earlyRps.push(...(ate && id <= 4 ? [`healer ${id} on tick ${game.ticks}`] : []));
        lastFoods += ate && id > 4 ? 1 : 0;
      }
    });
    expect(earlyRps).toEqual([]);
    expect(lastFoods).toBeGreaterThan(0);
  });
});

describe("60s wave 6 healer's 1x code", () => {
  it("delays the Stock-Up a tick, which hides the player from the 6s until it's on the defender", () => {
    const seenBy: boolean[] = [];
    playFixed(ONE_X, { healers: { 1: "d" }, until: 9.0 }, (game, scripted) => {
      const six = healerById(game, 1);
      if (six !== undefined && six.target === null) {
        seenBy.push(npcCanSee(game.map, six.position, scripted.playerOf("healer")!.position));
      }
    });
    expect(seenBy.length).toBeGreaterThan(0);
    expect(seenBy).not.toContain(true);
  });

  it("stays out of the healer spawn's sight as the 42s spawns", () => {
    let seen: boolean | undefined;
    playFixed(ONE_X, { until: 42.6 }, (game, scripted) => {
      if (game.ticks === waveTick(42.0)) {
        seen = npcCanSee(game.map, game.layout.healerSpawn, scripted.playerOf("healer")!.position);
      }
    });
    expect(seen).toBe(false);
  });

  it("always calls rp", () => {
    let called = false;
    playFixed(ONE_X, { until: 42.0 }, (game) => {
      called ||= game.messages.some(({ text }) => text.toLowerCase() === "rp");
    });
    expect(called).toBe(true);
  });
});
