import { describe, expect, it } from "vitest";
import { DISTRACTION_FOOD, HENKE_MAINSTACK, NORTH_OF_TRAP, NORTH_WEST_OF_TRAP } from "../../ba-sim/tiles";
import { playFixed } from "../../scripting/run/play-fixed";
import { isFood } from "../../sim/items/items";
import { chebyshev, sameTile, tile, type Tile } from "../../sim/tile";
import { waveTick } from "../../sim/wave/schedule";
import { preset } from "../catalog";

const STANDARD = preset("Standard", 9);

describe("Standard wave 9's defender", () => {
  it("lets a ws s second runner reach the Henke mainstack, so it doesn't crash the first into a Raaa", () => {
    let reached = false;
    let raaa = false;
    playFixed(STANDARD, { runners: "ws", until: 30.0 }, (game) => {
      if (game.ticks === waveTick(17.4)) {
        reached = sameTile(game.runners.byId(2)!.position, HENKE_MAINSTACK);
      }
      raaa ||= game.runners.list.some(({ speech }) => speech?.text === "Raaa!");
    });
    expect(reached).toBe(true);
    expect(raaa).toBe(false);
  });

  it("leads a short-fed 12s around from the logs to the trap, then steps onto the trap food", () => {
    let sprayedOut = false;
    let onTheFood = false;
    const healers = { 2: "h (93,65) 17.4(15,89)", 3: "h (55,81)" };
    playFixed(STANDARD, { healers, until: 42.0 }, (game) => {
      const target = game.healers.list.find(({ id }) => id === 2)?.target;
      const following = target?.kind === "player" && target.player === game.defender;
      sprayedOut ||= game.ticks >= waveTick(24.0) && game.ticks <= waveTick(33.0) && !following;
      onTheFood ||= game.ticks === waveTick(31.8) && sameTile(game.defender.position, NORTH_OF_TRAP);
    });
    expect(sprayedOut).toBe(false);
    expect(onTheFood).toBe(true);
  });

  // the second call's food the defender holds, and all the food on the trap food tile
  function trapFood(until: number): { kept: number; onTheTrap: number } {
    let kept = 0;
    let onTheTrap = 0;
    playFixed(STANDARD, { until }, (game) => {
      kept = game.defender.inventory.count(game.call);
      onTheTrap = game.ground.at(NORTH_OF_TRAP).filter(({ kind }) => isFood(kind)).length;
    });
    return { kept, onTheTrap };
  }

  it("adds all but 4 of the second call's food to the trap in one tick before the one-kill", () => {
    const before = trapFood(32.4);
    const after = trapFood(33.0);
    expect(after.kept).toBe(4);
    expect(after.onTheTrap - before.onTheTrap).toBe(before.kept - 4);
  });

  it("drops the last 4 and the bad food under them in one tick", () => {
    const before = trapFood(51.0);
    const after = trapFood(51.6);
    expect([before.kept, after.kept]).toEqual([4, 0]);
    expect(after.onTheTrap - before.onTheTrap).toBe(5);
  });

  it("drops the second call's food on the trap food after a crashed runner leaves it early", () => {
    let onTheTrap = 0;
    let onTheDistraction = 0;
    const fixed = { runners: "s se ee", healers: { 2: "h 16.8(24,28)" }, until: 43.2 };
    const { notes } = playFixed(STANDARD, fixed, (game) => {
      const called = (at: Tile) => game.ground.at(at).filter(({ kind }) => kind === game.call).length;
      onTheTrap = called(NORTH_OF_TRAP);
      onTheDistraction = Math.max(onTheDistraction, called(DISTRACTION_FOOD));
    });
    expect(notes.map(({ label }) => label)).toContain("drew a runner off the trap food");
    expect(onTheTrap).toBeGreaterThan(1);
    expect(onTheDistraction).toBe(0);
  });

  it("stands on the last food nw of trap when it's late for distraction food, so 4 runners still multi", () => {
    let held = true;
    const fixed = { runners: "s se ee", healers: { 2: "h 16.8(24,28)" }, until: 63.6 };
    const { deathTicks } = playFixed(STANDARD, fixed, (game) => {
      const standing = game.ticks >= waveTick(46.2) && game.ticks <= waveTick(60.0);
      held &&= !standing || sameTile(game.defender.position, NORTH_WEST_OF_TRAP);
    });
    expect(held).toBe(true);
    expect(deathTicks.filter((tick) => tick === waveTick(63.0))).toHaveLength(4);
  });

  it("takes the bad food nw of trap back only if the 48s runner goes west", () => {
    const badFoodLeft = (lastRunner: string) => {
      let left = 0;
      const fixed = { runners: `s se ee s s s s ${lastRunner}`, healers: { 2: "h 16.8(24,28)" }, until: 54.0 };
      playFixed(STANDARD, fixed, (game) => {
        const foods = game.ground.at(NORTH_WEST_OF_TRAP).filter(({ kind }) => isFood(kind));
        left = foods.filter(({ kind }) => kind !== game.call).length;
      });
      return left;
    };
    expect(badFoodLeft("w")).toBe(0);
    expect(badFoodLeft("s")).toBe(1);
  });

  it("shoots no runner that comes back to the trap after the bad food", () => {
    let shots = 0;
    let killed = false;
    playFixed(STANDARD, { until: 80.4 }, (game) => {
      const eighth = game.runners.byId(8);
      killed ||= eighth?.dying === true;
      shots = game.cannon.shots.filter(({ target }) => target === eighth).length || shots;
    });
    expect(shots).toBe(0);
    expect(killed).toBe(true);
  });
});

describe("Standard wave 9's healer player", () => {
  it("poisons a 30s missed in its window in the second call", () => {
    let foods = 0;
    const fixed = {
      healers: { 1: "h (17,92) 1 c", 2: "h (-8,81)" },
      rangers: { 1: "(23,15)" },
      until: 42.0,
    };
    playFixed(STANDARD, fixed, (game) => {
      foods = game.healers.list.find(({ id }) => id === 5)?.foodsEaten ?? foods;
    });
    expect(foods).toBeGreaterThan(0);
  });

  it("gives the 48s's food to the others when the 48s can't come by 54.0", () => {
    const foods = new Map<number, number>();
    const fixed = { runners: "ew w se", healers: { 2: "h (17,19)" }, until: 59.4 };
    playFixed(STANDARD, fixed, (game) => {
      game.healers.list.forEach(({ id, foodsEaten }) => foods.set(id, foodsEaten));
    });
    expect([3, 4, 5, 6].map((id) => foods.get(id))).toEqual([2, 2, 2, 2]);
  });

  it("restocks around the defender on the trap food", () => {
    let onTheFood = 0;
    const fixed = { healers: { 5: "d 4 d 5 d 51.0(47,4)" }, calls: { h: "t m" }, until: 59.4 };
    playFixed(STANDARD, fixed, (game) => {
      const held = game.ticks > waveTick(48.0) && sameTile(game.defender.position, NORTH_OF_TRAP);
      const runners = game.runners.list.filter(({ dying, position }) => !dying && sameTile(position, NORTH_OF_TRAP));
      onTheFood += held ? runners.length : 0;
    });
    expect(onTheFood).toBe(0);
  });

  it("finds a last healer that wanders off", () => {
    const fixed = { healers: { 6: "h (52,93) 60.0(36,93) 9 (12,-11)" }, until: 105.0 };
    const { notes, waveEndTick } = playFixed(STANDARD, fixed);
    expect(notes.map(({ label }) => label)).toContain("went after a healer out of view");
    expect(waveEndTick).toBe(waveTick(96.0));
  });
});

describe("Standard wave 9's main", () => {
  it("pins an rp healer that follows it west of the cannon until the healer player feeds it", () => {
    let pinned = 0;
    let fed = false;
    const fixed = { runners: "s w", healers: { 4: "d 4 (27,102) m" }, until: 48.0 };
    const { notes } = playFixed(STANDARD, fixed, (game) => {
      const twentyFour = game.healers.list.find(({ id }) => id === 4);
      if (twentyFour !== undefined && sameTile(twentyFour.position, tile(37, 35))) {
        pinned++;
        fed ||= twentyFour.foodsEaten === 2;
      }
    });
    expect(notes.map(({ label }) => label)).toContain("called the 4's rp");
    expect(pinned).toBeGreaterThan(3);
    expect(fed).toBe(true);
  });

  it("brings a 30s lured onto it out west back to the cannon without a spray", () => {
    let gap = Infinity;
    let targeted = false;
    const fixed = {
      runners: "s s s s e",
      healers: { 5: "d 38.4(25,52) 5 42.0(-16,95) m" },
      fighters: { 5: "(38,-5)" },
      until: 55.2,
    };
    playFixed(STANDARD, fixed, (game) => {
      const main = game.participants.find(({ name }) => name === "Main Attacker")!.player;
      const healer = game.healers.list.find(({ id }) => id === 5);
      if (healer !== undefined && game.ticks >= waveTick(45.0)) {
        gap = Math.min(gap, chebyshev(healer.position, main.position));
        targeted = healer.target?.kind === "player" && healer.target.player === main;
      }
    });
    // a healer sprays from beside its target
    expect(gap).toBeGreaterThan(1);
    expect(targeted).toBe(true);
  });

  it("shoots a fighter in reach while it waits, then stalls with its cape", () => {
    let stalled = false;
    const fixed = {
      runners: "e",
      healers: { 1: "h (-7,101)", 3: "h (53,-4) 1 d 4 m", 6: "m" },
      fighters: { 5: "(29,36) m d d d" },
      misses: "f5x2",
      until: 75.0,
    };
    const { notes } = playFixed(STANDARD, fixed, (game) => {
      stalled ||= game.ticks === waveTick(74.4) && game.schedule.stallEndsOn > game.ticks;
    });
    expect(notes.map(({ label }) => label)).toContain("shot a leftover while waiting");
    expect(stalled).toBe(true);
  });

  it("stalls for the last red only once it can be fired", () => {
    let shots = 0;
    const fixed = {
      runners: "wwe w s w",
      healers: { 3: "h 21.0(-15,91) 2 c", 4: "d (96,-13)", 5: "h (78,30) 1 d 5 h 5 d 65.4(-9,23)" },
      calls: { h: "t m" },
      until: 130.0,
    };
    const { waveEndTick } = playFixed(STANDARD, fixed, (game) => {
      shots = game.cannon.shots.filter(({ firedOn }) => firedOn >= waveTick(87.0)).length;
    });
    expect(waveEndTick).toBe(waveTick(97.8));
    expect(shots).toBeGreaterThan(1);
  });
});
