import { describe, expect, it } from "vitest";
import { waveTick } from "../../sim/wave/schedule";
import { presetWave } from "../../scripting/preset";
import { playFixed } from "../../scripting/run/play-fixed";
import { play } from "../../scripting/run/sweep";
import { inRenderDistance } from "../../sim/player/render-distance";
import { HENKE_MAINSTACK } from "../../ba-sim/tiles";
import { sameTile, tile } from "../../sim/tile";
import { preset } from "../catalog";

const options = { ...presetWave(preset("No X", 8)), depth: 1, attackersPotted: true };

describe("W8 No X", () => {
  it("has the defender feed runners that the multi missed once the reds run out", () => {
    const { allDeadTick } = playFixed(preset("No X", 8), {
      runners: "we s eeee s e",
      healers: {
        1: "h (-11,18) 16.8(-10,57) 18.6(61,-13)",
        2: "h 17.4(17,51)",
        3: "h (52,6) 1 d 4 h 3 h 6",
        4: "h 3 d 4 d 4 d 6",
        6: "h 3 40.8(21,50) d 7 m",
      },
      fighters: { 1: "8.4(12,-6) c" },
      calls: { h: "t m" },
      until: 150.0,
    });
    // 130.8 without the food
    expect(allDeadTick).toBeLessThan(waveTick(114.0));
  });

  it("lets a ws s second runner reach the Henke mainstack as the defender drops it", () => {
    let reached = false;
    play(options, "wswsss s s s s s s".split(" "), (game) => {
      if (game.ticks === waveTick(17.4)) {
        reached = sameTile(game.runners.list.find(({ id }) => id === 2)!.position, HENKE_MAINSTACK);
      }
    });
    expect(reached).toBe(true);
  });

  it("has the 2a dark bow a surviving 48s ranger again on its way to the safe zone", () => {
    let diedOn: number | null = null;
    let onSafeZone: number | null = null;
    play({ ...options, seed: 18, maxTicks: waveTick(63.0) }, [], (game) => {
      const second = game.participants.find(({ name }) => name === "2nd Attacker")!.player;
      const ranger = game.combat.ranger.list.find(({ spawnedOn }) => spawnedOn === waveTick(48.0));
      diedOn ??= ranger?.diedOn ?? null;
      onSafeZone ??= sameTile(second.position, tile(36, 31)) ? game.ticks : null;
    });
    expect(diedOn).toBe(waveTick(57.6));
    expect(onSafeZone).toBe(waveTick(60.6));
  });

  it("has the 2a kill a surviving 42s fighter on its way to the safe zone", () => {
    let killedFrom: number | null = null;
    play({ ...options, seed: 1, maxTicks: waveTick(63.0) }, [], (game) => {
      const second = game.participants.find(({ name }) => name === "2nd Attacker")!.player;
      const fighter = game.combat.fighter.list.find(({ spawnedOn }) => spawnedOn === waveTick(42.0));
      if (fighter?.diedOn === game.ticks) {
        killedFrom = second.position.x;
      }
    });
    expect(killedFrom).not.toBeNull();
    expect(killedFrom!).toBeLessThan(36);
  });

  it("has the defender leave the trap in time to bring the 30s and 36s to tiles of their own", () => {
    let tiles: string[] = [];
    play({ ...options, seed: 1, maxTicks: waveTick(63.6) }, [], (game) => {
      const rps = game.healers.list.filter(({ id }) => id === 5 || id === 6);
      tiles = rps.map(({ position }) => `${position.x},${position.y}`);
    });
    expect(tiles).toEqual(["42,31", "43,33"]);
  });

  it("has the defender step out for an unimportant healer's spray, not the 30s's or 36s's", () => {
    const sprayers: number[] = [];
    const { notes } = play({ ...options, seed: 3, maxTicks: waveTick(53.4) }, [], (game) => {
      const onDefender = game.healers.playerSprays.filter(
        ({ tick, player }) => tick === game.ticks && player === game.defender,
      );
      sprayers.push(...onDefender.filter(({ tick }) => tick >= waveTick(52.2)).map(({ healer }) => healer));
    });
    expect(notes.map(({ label }) => label)).toContain("lost a healer beside the trap");
    expect(sprayers.length).toBeGreaterThan(0);
    expect(sprayers.every((id) => id < 5)).toBe(true);
  });

  it("saves the healer's food for the 60s when the 36s is out west in the last call", () => {
    const eaten = new Map<number, number>();
    play({ ...options, seed: 35 }, [], (game) => {
      game.healers.list.forEach(({ id, foodsEaten }) => eaten.set(id, foodsEaten));
    });
    // one second call food, then two in the last call
    expect(eaten.get(6)).toBe(3);
    expect(eaten.get(7)).toBeGreaterThan(8);
  });
});

describe("W8 X", () => {
  const xOptions = { ...presetWave(preset("X", 8)), depth: 1, attackersPotted: true };

  it.each([1, 2, 3, 4, 5])("has the main's cape end on 68.4 or later on seed %i", (seed) => {
    let endsOn = 0;
    play({ ...xOptions, seed, maxTicks: waveTick(60.6) }, [], (game) => (endsOn = game.schedule.stallEndsOn));
    expect(endsOn).toBeGreaterThanOrEqual(waveTick(68.4));
  });

  it("has the defender hold the 30s and 36s apart east of the cannon until both eat", () => {
    const apart: boolean[] = [];
    let ate = 0;
    play({ ...xOptions, seed: 1798242654095, maxTicks: waveTick(58.2) }, [], (game) => {
      if (game.ticks >= waveTick(54.6)) {
        const [thirty, thirtySix] = [5, 6].map((id) => game.healers.list.find((healer) => healer.id === id)!);
        apart.push(!sameTile(thirty!.position, thirtySix!.position));
        ate = thirty!.foodsEaten;
      }
    });
    expect(apart.length).toBeGreaterThan(0);
    expect(apart.every(Boolean)).toBe(true);
    expect(ate).toBeGreaterThan(1);
  });

  it("has the main study Nuff's in the 3x code for a 24s on the healer, so the 30s eats in the first call", () => {
    const threeX = { ...presetWave(preset("X", 8), { params: { healer: { threeX: true } } }), depth: 1, seed: 3 };
    let thirtyFed: number | null = null;
    const { notes } = play({ ...threeX, attackersPotted: true }, [], (game) => {
      const thirty = game.healers.list.find(({ id }) => id === 5);
      if (thirtyFed === null && thirty !== undefined && thirty.foodsEaten > 0) {
        thirtyFed = game.ticks;
      }
    });
    expect(notes.map(({ label }) => label)).toContain("studied Nuff's");
    expect(thirtyFed).toBe(waveTick(30.6));
  });

  it("poisons the 30s before 33.0 after a wrong guess at the second call", () => {
    let poisonedOn: number | null = null;
    play({ ...xOptions, seed: 1, maxTicks: waveTick(33.0) }, [], (game) => {
      const thirty = game.healers.list.find(({ spawnedOn }) => spawnedOn === waveTick(30.0));
      poisonedOn ??= thirty !== undefined && thirty.foodsEaten > 0 ? game.ticks : null;
    });
    expect(poisonedOn).toBe(waveTick(32.4));
  });

  it("has a collector with no first call eggs skip the 36s and load converted reds by 54.0", () => {
    // no blues within reach by 19.2
    const threeX = { ...presetWave(preset("X", 8), { params: { healer: { threeX: true } } }), depth: 1 };
    let loaded = 0;
    let seen = false;
    const calls = new Set<string>();
    play({ ...threeX, seed: 124, attackersPotted: true, maxTicks: waveTick(54.0) }, [], (game) => {
      const { player } = game.participants.find(({ role }) => role === "collector")!;
      seen ||= game.ticks === waveTick(36.0) && inRenderDistance(player.position, game.layout.healerSpawn);
      loaded = game.cannon.count("red");
      game.messages.filter(({ from }) => from === player).forEach(({ text }) => calls.add(text));
    });
    expect(seen).toBe(false);
    expect(loaded).toBe(4);
    expect(calls).toContain("4r");
  });

  it.each([1797870038266, 178])("feeds a 24s that stops short of the 3x code's healer player, on seed %d", (seed) => {
    const threeX = { ...presetWave(preset("X", 8), { params: { healer: { threeX: true } } }), depth: 1, seed };
    const foods = new Map<number, number>();
    play({ ...threeX, attackersPotted: true, maxTicks: waveTick(30.0) }, [], (game) => {
      game.healers.list.forEach(({ id, foodsEaten }) => foods.set(id, foodsEaten));
    });
    expect(foods.get(4)).toBeGreaterThan(0);
    // the 6s's rp still lands
    expect(foods.get(1)).toBe(4);
  });

  it.each([
    { name: "a single first call blue, by staying west for more", seed: 3, wanted: 5 },
    { name: "eggs that all broke converting, from around the trap", seed: 199, wanted: 1 },
  ])("has the collector make up for $name", ({ seed, wanted }) => {
    const threeX = { ...presetWave(preset("X", 8), { params: { healer: { threeX: true } } }), depth: 1, seed };
    let loaded = 0;
    play({ ...threeX, attackersPotted: true, maxTicks: waveTick(54.6) }, [], (game) => {
      loaded = game.cannon.count("red");
    });
    expect(loaded).toBeGreaterThanOrEqual(wanted);
  });

  it("has the main cape once a red loaded after the 54s spawn can be fired", () => {
    let readyAtCape: number | null = null;
    const { waveEndTick } = play({ ...xOptions, seed: 1798317867954 }, [], (game) => {
      if (game.scrollerStall?.endsWith("-cape")) {
        readyAtCape ??= game.cannon.ready("red");
      }
    });
    expect(readyAtCape).toBe(1);
    // ended on 78.0 with the eggs stuck during the stall
    expect(waveEndTick).toBeLessThan(waveTick(78.0));
  });

  it("has the main cape on the last click before the call change without eggs", () => {
    let stalledFrom: number | null = null;
    const scripts = { ...xOptions.scripts, collector: undefined };
    play({ ...xOptions, scripts, seed: 1, maxTicks: waveTick(63.0) }, [], (game) => {
      stalledFrom ??= game.scrollerStall?.endsWith("-cape") ? game.ticks : null;
    });
    expect(stalledFrom).toBe(waveTick(60.6));
  });

  it("feeds a 30s that walks past the healer player on the way back from the restock", () => {
    const threeX = { ...presetWave(preset("X", 8), { params: { healer: { threeX: true } } }), depth: 1 };
    let foods = 0;
    play({ ...threeX, seed: 53, attackersPotted: true, maxTicks: waveTick(57.0) }, [], (game) => {
      foods = game.healers.list.find(({ id }) => id === 5)?.foodsEaten ?? foods;
    });
    expect(foods).toBe(5);
  });

  it("spams the 54s instead of chasing a 36s that the 2a drags off the launcher", () => {
    const threeX = presetWave(preset("X", 8), { params: { healer: { threeX: true } } });
    let foods = 0;
    const fixed = {
      runners: "s e",
      healers: {
        2: "h (-13,-4)",
        4: "h (101,22)",
        5: "h 2 h (91,105) 44.4(88,13) 3 d 50.4(46,37)",
        6: "d 6 s",
      },
      misses: "f7",
      until: 63.0,
    };
    playFixed(threeX, fixed, (game) => {
      foods = game.healers.list.find(({ id }) => id === 7)?.foodsEaten ?? foods;
    });
    expect(foods).toBe(3);
  });

  it.each([
    ["w w", "ww", 67.8],
    ["w w, w with one food fewer for the second call", "ww w", 69.6],
  ])("multikills the runners on %s", (_, runners, lastDeath) => {
    const threeX = presetWave(preset("X", 8), { params: { healer: { threeX: true } } });
    const { allDeadTick, escapes } = playFixed(threeX, { runners });
    expect(escapes).toBe(0);
    expect(allDeadTick).toBe(waveTick(lastDeath));
  });
});
