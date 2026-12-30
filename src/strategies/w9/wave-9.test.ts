import { describe, expect, it } from "vitest";
import { waveSeconds } from "../../sim/wave/schedule";
import { recordWave } from "../../scripting/run/scripted-game";
import { collectorScript, defenderScript } from "../../ba-sim/core/scripts";
import { scriptOf } from "../../scripting/script-info";
import { stopWhen } from "../../ba-sim/utils/basics/each-tick";
import blueCollector from "./w9-blue-coll";
import blueDefender from "./w9-blue-def";
import { presetWave } from "../../scripting/preset";
import { permutations, play, sweep, type SweepResult } from "../../scripting/run/sweep";
import { HENKE_MAINSTACK, NORTH_OF_TRAP } from "../../ba-sim/tiles";
import { isFood } from "../../sim/items/items";
import { chebyshev, sameTile, tile } from "../../sim/tile";
import { waveTick } from "../../sim/wave/schedule";
import { preset } from "../catalog";

const options = { ...presetWave(preset("Blue")), depth: 1, attackersPotted: true };
const end = ({ allDeadTick }: SweepResult) => (allDeadTick === null ? null : waveSeconds(allDeadTick));
const playMovements = (movements: string) => play(options, movements.split(" "));
const noted = (result: SweepResult, label: string) => result.notes.some((note) => note.label === label);

describe("Blue wave 9", () => {
  it("kills every runner by 73.8 when they all go south", () => {
    expect(end(playMovements("s s s s s s s s s"))).toBeCloseTo(73.8);
  });

  it("multikills a last west runner by 75.0 with the 2a, which takes until 76.2 without one", () => {
    const lastWest = "s s s s s s s s w".split(" ");
    const withTwoA = play({ ...options, seed: 3 }, lastWest);
    expect(noted(withTwoA, "2a standing on trap food")).toBe(true);
    expect(end(withTwoA)).toBeCloseTo(75.0);
    const alone = play(
      { ...options, seed: 3, scripts: { collector: options.scripts.collector, defender: options.scripts.defender } },
      lastWest,
    );
    expect(end(alone)).toBeCloseTo(76.2);
  });

  it.each(["s s e s e e e s s", "s w s e e s s s s", "e e s s s s s s s"])(
    "kills every runner by 73.8 with any runner 2 opener (%s)",
    (movements) => {
      expect(end(playMovements(movements))).toBeCloseTo(73.8);
    },
  );

  // hiding from the 24s healer instead, the wave never ends on seed 7
  it("soft crashes runner 2 on the north-west trap food after an e e start", () => {
    expect(end(play({ ...options, seed: 7 }, "e e e w s s s s s".split(" ")))).toBeCloseTo(73.8);
  });

  // call 2 on seed 5 is the bad food under the trap food, so the defender lacks the last food without it
  it("takes back the bad food next to the trap when the next call is that food", () => {
    const result = play({ ...options, seed: 5 }, "s s s s s s s s s".split(" "));
    expect(noted(result, "took back the old bad food next to the trap")).toBe(true);
    expect(end(result)).toBeCloseTo(73.8);
  });

  const brokenTrap = {
    wave: 9,
    seed: 1,
    hammerEquipped: true,
    defenderLevel: 5,
    runnerMovements: "s s w s w w w w w".split(" "),
    attackersPotted: true,
    spawnCombatNpcs: true,
  };

  it("has the team shoot the runner left after the trap breaks", () => {
    const recording = recordWave(brokenTrap, options);
    expect(recording.allRunnersDead).toBe(true);
    expect(waveSeconds(recording.ticks)).toBeCloseTo(90.6);
  });

  it("has the defender feed the runner left after the trap breaks if the collector brings no more reds", () => {
    const plan = collectorScript({
      ...blueCollector,
      id: "test-blue-coll-no-finish",
      *run(c, values) {
        yield* stopWhen(() => c.time >= 73.2, blueCollector.run(c, values));
      },
    });
    const recording = recordWave(brokenTrap, {
      ...options,
      scripts: { ...options.scripts, collector: scriptOf(plan) },
    });
    expect(recording.allRunnersDead).toBe(true);
  });

  // the Blue defender's plan without its finish, as it ended before the finish came in
  it("ends a failed wave when the trap breaks after the defender's script has ended", () => {
    const plan = defenderScript({
      ...blueDefender,
      id: "test-blue-def-no-finish",
      *run(d, values) {
        yield* stopWhen(() => d.time >= 78.0, blueDefender.run(d, values));
      },
    });
    const recording = recordWave(brokenTrap, { ...options, scripts: { ...options.scripts, defender: scriptOf(plan) } });
    expect(recording.allRunnersDead).toBe(false);
    expect(waveSeconds(recording.ticks)).toBeCloseTo(78.0);
  });

  // the main stalls just before the 60.0 spawn check
  it.each(permutations(2, 1).map((moves) => moves.join(" ")))(
    "stays out of sight of the 18s healer and has every runner out by 54.0 on %s",
    (moves) => {
      const results = sweep({ ...options, runners: 5, prefix: moves.split(" "), maxTicks: waveTick(54.6) });
      expect(results.flatMap((result) => result.notes).filter((note) => note.label.startsWith("seen"))).toEqual([]);
      expect(new Set(results.map((result) => result.spawnTicks[8]))).toEqual(new Set([waveTick(54.0)]));
    },
  );
});

describe("Blue wave 9 without a zombie", () => {
  it("has the collector lure the 8th healer once the main, who holds an rp, calls for it", () => {
    // seed 95: the main holds the 30s, and the 2nd attacker is still cleaning up as the 8th spawns
    let called = false;
    let lured = false;
    const wave = {
      ...presetWave(preset("Blue", 9)),
      depth: 1,
      attackersPotted: true,
      seed: 95,
      maxTicks: waveTick(120),
    };
    const { waveEndTick } = play(wave, [], (game) => {
      called ||= game.messages.some(({ text, channel }) => text === "Lure" && channel === "public");
      const target = game.healers.list.find(({ id }) => id === 8)?.target;
      const collector = game.participants.find(({ role }) => role === "collector")!.player;
      lured ||= target?.kind === "player" && target.player === collector;
    });
    expect(called).toBe(true);
    expect(lured).toBe(true);
    expect(waveEndTick).not.toBeNull();
  });

  it("shoots a last runner that finds the mainstack eaten once the others die", () => {
    const wave = {
      ...presetWave(preset("Blue", 9)),
      depth: 1,
      attackersPotted: true,
      seed: 1798647416656,
      maxTicks: waveTick(120),
    };
    const { deathTicks, waveEndTick } = play(wave, []);
    expect(deathTicks[7]).toBe(waveTick(73.8));
    expect(deathTicks[8]).toBeLessThanOrEqual(waveTick(81));
    expect(waveEndTick).toBeLessThanOrEqual(waveTick(90));
  });
});

describe("Wave 9's last healer", () => {
  it.each([
    { name: "Standard", seed: 88, by: 95.4 },
    { name: "Blue", seed: 188, by: 105.0 },
  ])("gets found by the healer player after it wanders off ($name)", ({ name, seed, by }) => {
    const wave = { ...presetWave(preset(name, 9)), depth: 1, attackersPotted: true, seed, maxTicks: waveTick(by) };
    const result = play(wave, []);
    expect(noted(result, "went after a healer out of view")).toBe(true);
    expect(result.waveEndTick).not.toBeNull();
  });
});

describe("W9 Standard", () => {
  const standard = { ...presetWave(preset("Standard", 9)), depth: 1, attackersPotted: true };

  it("lets a ws s second runner reach the Henke mainstack, so it doesn't crash the first into a Raaa", () => {
    let reached = false;
    let raaa = false;
    play({ ...standard, seed: 2 }, "wswsss s s s s s s s s".split(" "), (game) => {
      if (game.ticks === waveTick(17.4)) {
        reached = sameTile(game.runners.list.find(({ id }) => id === 2)!.position, HENKE_MAINSTACK);
      }
      raaa ||= game.runners.list.some(({ speech }) => speech?.text === "Raaa!");
    });
    expect(reached).toBe(true);
    expect(raaa).toBe(false);
  });

  it("has the defender lead a short-fed 12s around from the logs to the trap, then step onto the trap food", () => {
    let sprayedOut = false;
    let onTheFood = false;
    const wave = { ...standard, attackersPotted: false, seed: 63, maxTicks: waveTick(42.0) };
    const result = play(wave, [], (game) => {
      const target = game.healers.list.find(({ id }) => id === 2)?.target;
      const following = target?.kind === "player" && target.player === game.defender;
      sprayedOut ||= game.ticks >= waveTick(24.0) && game.ticks <= waveTick(33.0) && !following;
      onTheFood ||= game.ticks === waveTick(31.8) && sameTile(game.defender.position, NORTH_OF_TRAP);
    });
    expect(noted(result, "led healers around from the logs")).toBe(true);
    expect(sprayedOut).toBe(false);
    expect(onTheFood).toBe(true);
  });

  it("poisons a 30s missed in its window in the second call", () => {
    let foods = 0;
    play({ ...standard, attackersPotted: false, seed: 368, maxTicks: waveTick(42.0) }, [], (game) => {
      foods = game.healers.list.find(({ id }) => id === 5)?.foodsEaten ?? foods;
    });
    expect(foods).toBeGreaterThan(0);
  });

  it("has the main pin an rp healer that follows it west of the cannon until the healer player feeds it", () => {
    let pinned = 0;
    let fed = false;
    const wave = { ...standard, attackersPotted: false, seed: 164, maxTicks: waveTick(48.0) };
    const result = play(wave, [], (game) => {
      const twentyFour = game.healers.list.find(({ id }) => id === 4);
      if (twentyFour !== undefined && sameTile(twentyFour.position, tile(37, 35))) {
        pinned++;
        fed ||= twentyFour.foodsEaten === 2;
      }
    });
    expect(result.notes.some(({ label }) => /^called the \d's rp$/.test(label))).toBe(true);
    expect(pinned).toBeGreaterThan(3);
    expect(fed).toBe(true);
  });

  it("has the waiting main shoot a fighter in reach, then stall with its cape", () => {
    let hitpoints = Infinity;
    let stalled = false;
    const wave = { ...standard, attackersPotted: false, seed: 52, maxTicks: waveTick(75.0) };
    play(wave, [], (game) => {
      const six = game.combat.fighter.list.find(({ id }) => id === 1);
      hitpoints = six?.hitpoints ?? hitpoints;
      stalled ||= game.ticks === waveTick(74.4) && game.schedule.stallEndsOn > game.ticks;
    });
    expect(hitpoints).toBe(0);
    expect(stalled).toBe(true);
  });

  it("has the main stall for the last red only once it can be fired", () => {
    let shots = 0;
    const result = play({ ...standard, attackersPotted: false, seed: 19 }, [], (game) => {
      shots = game.cannon.shots.filter(({ firedOn }) => firedOn >= waveTick(87.0)).length;
    });
    expect(result.waveEndTick).toBeLessThanOrEqual(waveTick(99.0));
    expect(shots).toBeGreaterThan(1);
  });

  it("shoots no runner that comes back to the trap after the bad food", () => {
    let shots = 0;
    let killed: number | null = null;
    play({ ...standard, seed: 15, maxTicks: waveTick(80.4) }, [], (game) => {
      const eighth = game.runners.list.find(({ id }) => id === 8);
      killed ??= eighth?.dying === true ? game.ticks : null;
      shots = game.cannon.shots.filter(({ target }) => target === eighth).length || shots;
    });
    expect(shots).toBe(0);
    expect(killed).not.toBeNull();
  });

  it("has the healer give the 48s's food to the others when the 48s can't come by 54.0", () => {
    const foods = new Map<number, number>();
    play({ ...standard, attackersPotted: false, seed: 545, maxTicks: waveTick(59.4) }, [], (game) => {
      game.healers.list.forEach(({ id, foodsEaten }) => foods.set(id, foodsEaten));
    });
    expect([3, 4, 5, 6].map((id) => foods.get(id))).toEqual([2, 2, 2, 2]);
  });

  it("has the defender add all but 4 of the second call's food to the trap in one tick before the one-kill", () => {
    const { kept, onTheTrap } = trapFood(1798229281376, 36.0);
    expect(kept).toBe(4);
    expect(onTheTrap).toBe(6);
  });

  it("has the defender drop the last 4 and the bad food under them in one tick", () => {
    const before = trapFood(1798229281376, 51.0);
    const after = trapFood(1798229281376, 51.6);
    expect([before.kept, after.kept]).toEqual([4, 0]);
    expect(after.onTheTrap - before.onTheTrap).toBe(5);
  });

  it.each([42, 303])("has the healer restock around the defender on the trap food (seed %d)", (seed) => {
    let onTheFood = 0;
    play({ ...standard, seed, maxTicks: waveTick(59.4) }, [], (game) => {
      const held = game.ticks > waveTick(48.0) && sameTile(game.defender.position, NORTH_OF_TRAP);
      const runners = game.runners.list.filter(({ dying, position }) => !dying && sameTile(position, NORTH_OF_TRAP));
      onTheFood += held ? runners.length : 0;
    });
    expect(onTheFood).toBe(0);
  });

  // the second call's food the defender holds, and all the food on the trap food tile
  function trapFood(seed: number, time: number): { kept: number; onTheTrap: number } {
    let kept = 0;
    let onTheTrap = 0;
    play({ ...standard, seed, maxTicks: waveTick(time) }, [], (game) => {
      kept = game.defender.inventory.count(game.call);
      onTheTrap = game.ground.at(NORTH_OF_TRAP).filter(({ kind }) => isFood(kind)).length;
    });
    return { kept, onTheTrap };
  }

  it("has the main bring a 30s lured onto it out west back to the cannon without a spray", () => {
    const BACK_AT_THE_CANNON = waveTick(55.2);
    let gap = Infinity;
    let targeted = false;
    play({ ...standard, seed: 33, maxTicks: BACK_AT_THE_CANNON }, [], (game) => {
      const main = game.participants.find(({ name }) => name === "Main Attacker")!.player;
      const healer = game.healers.list.find(({ spawnedOn }) => spawnedOn === waveTick(30.0));
      if (healer !== undefined && game.ticks >= waveTick(45.0)) {
        gap = Math.min(gap, chebyshev(healer.position, main.position));
        targeted = healer.target?.kind === "player" && healer.target.player === main;
      }
    });
    // a healer sprays from beside its target
    expect(gap).toBeGreaterThan(1);
    expect(targeted).toBe(true);
  });
});
