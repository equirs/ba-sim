import { describe, expect, it } from "vitest";
import { presetWave } from "../../scripting/preset";
import { playFixed, type FixedWave } from "../../scripting/run/play-fixed";
import type { SweepResult } from "../../scripting/run/sweep";
import type { Game } from "../../sim/game";
import { inRenderDistance } from "../../sim/player/render-distance";
import { sameTile } from "../../sim/tile";
import { waveTick } from "../../sim/wave/schedule";
import { preset } from "../catalog";

const TWO_X = presetWave(preset("X", 8));
const THREE_X = presetWave(preset("X", 8), { params: { healer: { threeX: true } } });
const labels = (result: SweepResult) => result.notes.map((note) => note.label);
const healer = (game: Game, id: number) => game.healers.list.find((each) => each.id === id);

/** When the main's cape started and ended, and the reds that could be fired as it started. */
function capeIn(fixed: FixedWave, lateRedOn?: number) {
  const cape = { from: 0, until: 0, reds: 0 };
  // without a collector, the only red is the late one
  const team = lateRedOn === undefined ? TWO_X : withoutCollector();
  playFixed(team, { until: 63.0, ...fixed }, (game) => {
    if (game.ticks === lateRedOn) {
      game.cannon.load("red", 1);
    }
    if (cape.from === 0 && game.scrollerStall?.endsWith("-cape")) {
      cape.from = game.ticks;
      cape.reds = game.cannon.ready("red");
    }
    cape.until = Math.max(cape.until, game.schedule.stallEndsOn);
  });
  return cape;
}

function withoutCollector() {
  return { ...TWO_X, scripts: { ...TWO_X.scripts, collector: undefined } };
}

describe("W8 X main", () => {
  it.each(["r g", "g b", "b r"])("has the cape end on 68.4 with the collector's calls %s", (c) => {
    const { from, until } = capeIn({ calls: { c } });
    expect(from).toBe(waveTick(55.8));
    expect(until).toBe(waveTick(68.4));
  });

  it("capes once a red loaded after the 54s spawn can be fired", () => {
    const { from, reds } = capeIn({}, waveTick(57.0));
    expect(from).toBe(waveTick(58.8));
    expect(reds).toBe(1);
  });

  it("capes on the last click before the call change without eggs", () => {
    const { from, reds } = capeIn({}, Infinity);
    expect(from).toBe(waveTick(60.6));
    expect(reds).toBe(0);
  });

  it("studies Nuff's in the 3x code for a 24s on the healer, so the 30s eats in the first call", () => {
    let thirtyFed: number | null = null;
    const result = playFixed(THREE_X, { healers: { 4: "h" }, until: 33.0 }, (game) => {
      thirtyFed ??= (healer(game, 5)?.foodsEaten ?? 0) > 0 ? game.ticks : null;
    });
    expect(labels(result)).toContain("studied Nuff's");
    expect(thirtyFed).toBe(waveTick(30.6));
  });
});

describe("W8 X defender", () => {
  it.each([
    { runners: "w", healers: { 6: "d (28,59)" } },
    { runners: "s se", healers: { 6: "d 5 d (-12,94)" } },
  ])("holds the 30s and 36s apart east of the cannon while the 30s eats, on $runners", (fixed) => {
    const apart: boolean[] = [];
    let foods = 0;
    const result = playFixed(TWO_X, { ...fixed, until: 58.2 }, (game) => {
      if (game.ticks >= waveTick(54.6)) {
        apart.push(!sameTile(healer(game, 5)!.position, healer(game, 6)!.position));
        foods = healer(game, 5)!.foodsEaten;
      }
    });
    expect(labels(result)).toContain("held healers apart from the cannon's corner");
    expect(apart).toEqual(Array(7).fill(true));
    expect(foods).toBe(5);
  });

  it.each([
    ["w w", "ww", 67.8],
    ["w w, w with one food fewer for the second call", "ww w", 69.6],
  ])("multikills the runners on %s", (_, runners, lastDeath) => {
    const { allDeadTick, escapes } = playFixed(THREE_X, { runners });
    expect(escapes).toBe(0);
    expect(allDeadTick).toBe(waveTick(lastDeath));
  });
});

describe("W8 X collector", () => {
  // luring the 36s instead loads at most 1
  it.each([
    { name: "no eggs", misses: "r1x4 r2", blues: 0 },
    { name: "a single blue", misses: "r1x3", blues: 1 },
  ])("skips the 36s with $name from the first call, and stays west for more", ({ misses, blues }) => {
    let firstCall: number | null = null;
    let seen: boolean | null = null;
    let loaded = 0;
    playFixed(THREE_X, { misses, calls: { c: "b" }, until: 54.0 }, (game, scripted) => {
      const collector = scripted.playerOf("collector")!;
      if (game.ticks === waveTick(19.8)) {
        firstCall = collector.inventory.count("blue-egg");
      }
      if (game.ticks === waveTick(36.0)) {
        seen = inRenderDistance(collector.position, game.layout.healerSpawn);
      }
      loaded = game.cannon.count("red");
    });
    expect(firstCall).toBe(blues);
    expect(seen).toBe(false);
    expect(loaded).toBe(4);
  });

  it("loads reds from around the trap when all the eggs broke converting", () => {
    let loaded = 0;
    const result = playFixed(THREE_X, { calls: { c: "b r" }, until: 54.0 }, (game) => {
      game.rolls.eggSurvives = () => false;
      loaded = game.cannon.count("red");
    });
    expect(labels(result)).toContain("no reds left, took eggs around the trap");
    expect(loaded).toBe(2);
  });
});

describe("W8 X healer", () => {
  it("poisons the 30s before 33.0 after a wrong guess at the second call", () => {
    let poisonedOn: number | null = null;
    playFixed(TWO_X, { calls: { h: "t m" }, until: 33.0 }, (game) => {
      poisonedOn ??= (healer(game, 5)?.foodsEaten ?? 0) > 0 ? game.ticks : null;
    });
    expect(poisonedOn).toBe(waveTick(32.4));
  });

  it("goes to feed a 24s that stays at its spawn in the 3x code, and still rps the 6s", () => {
    const foods = new Map<number, number>();
    playFixed(THREE_X, { runners: "se", healers: { 2: "h 1 h", 4: "h" }, until: 30.0 }, (game) => {
      game.healers.list.forEach(({ id, foodsEaten }) => foods.set(id, foodsEaten));
    });
    expect(foods.get(4)).toBe(1);
    expect(foods.get(1)).toBe(4);
  });

  it("feeds a 30s passed on the way back from the restock", () => {
    let foods = 0;
    const result = playFixed(THREE_X, { healers: { 5: "h 36.6(95,6) 3 h" }, until: 57.0 }, (game) => {
      foods = healer(game, 5)?.foodsEaten ?? foods;
    });
    expect(labels(result)).toContain("fed the healer #5 passed on the way back");
    expect(foods).toBe(3);
  });

  it("spams the 54s instead of chasing a 36s that the 2a drags off the launcher", () => {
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
    playFixed(THREE_X, fixed, (game) => {
      foods = healer(game, 7)?.foodsEaten ?? foods;
    });
    expect(foods).toBe(3);
  });
});
