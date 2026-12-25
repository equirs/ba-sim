import { describe, expect, it } from "vitest";
import { waveSeconds } from "../../sim/wave/schedule";
import { recordWave } from "../../sim/scripting/scripted-game";
import { defenderScript } from "../../sim/scripting/module/core/scripts";
import { scriptOf } from "../../sim/scripting/script-info";
import { stopWhen } from "../../sim/scripting/module/utils/basics/each-tick";
import blueDefender from "./w9-blue-def";
import { presetWave } from "../../sim/scripting/preset";
import { play, sweep, type SweepResult } from "../../sim/scripting/sweep";
import { HENKE_MAINSTACK, NORTH_OF_TRAP } from "../../sim/scripting/module/tiles";
import { isFood } from "../../sim/items/items";
import { chebyshev, sameTile } from "../../sim/tile";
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
    // on seed 1 the 2a leads the 42s healer to the platform instead
    const lastWest = "s s s s s s s s w".split(" ");
    const withTwoA = play({ ...options, seed: 2 }, lastWest);
    expect(noted(withTwoA, "2a holding the trap food")).toBe(true);
    expect(end(withTwoA)).toBeCloseTo(75.0);
    const alone = play(
      { ...options, seed: 2, scripts: { collector: options.scripts.collector, defender: options.scripts.defender } },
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

  // the trap breaks after the staggered healers die, and the defender feeds the runners left
  it("has the defender feed runners left after the trap breaks", () => {
    const recording = recordWave(brokenTrap, options);
    expect(recording.allRunnersDead).toBe(true);
    expect(waveSeconds(recording.ticks)).toBeCloseTo(111.0);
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
  it("stays out of sight of the 18s healer and has every runner out by 54.0", () => {
    const results = sweep({ ...options, runners: 5 });
    expect(results.flatMap((result) => result.notes).filter((note) => note.label.startsWith("seen"))).toEqual([]);
    const finished = results.filter((result) => result.allDeadTick !== null);
    expect(Math.max(...finished.map((result) => waveSeconds(result.spawnTicks[8]!)))).toBeCloseTo(54.0);
    // the sweep takes about 60s alone
  }, 180_000);
});

describe("Wave 9's last healer", () => {
  it.each([
    { name: "Standard", seed: 164, by: 114.0 },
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
    play({ ...standard, seed: 14, maxTicks: BACK_AT_THE_CANNON }, [], (game) => {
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
