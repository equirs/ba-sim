import { describe, expect, it } from "vitest";
import { collectorScript, defenderScript } from "../../ba-sim/core/scripts";
import { NORTH_WEST_OF_TRAP } from "../../ba-sim/tiles";
import { stopWhen } from "../../ba-sim/utils/basics/each-tick";
import { presetWave } from "../../scripting/preset";
import { playFixed, type FixedWave } from "../../scripting/run/play-fixed";
import { permutations, type SweepResult } from "../../scripting/run/sweep";
import { scriptOf } from "../../scripting/script-info";
import { sameTile } from "../../sim/tile";
import { waveTick } from "../../sim/wave/schedule";
import { preset } from "../catalog";
import blueCollector from "./w9-blue-coll";
import blueDefender from "./w9-blue-def";

const BLUE = preset("Blue", 9);
const noted = (result: SweepResult, label: string) => result.notes.some((note) => note.label === label);

describe("Blue wave 9", () => {
  it("multikills a last west runner by 75.0 with the 2a, which takes until 76.2 without one", () => {
    const lastWest = { runners: "s s s s s s s s w", calls: { c: "b" } };
    const withTwoA = playFixed(BLUE, lastWest);
    expect(noted(withTwoA, "2a standing on trap food")).toBe(true);
    expect(withTwoA.allDeadTick).toBe(waveTick(75.0));
    const team = presetWave(BLUE);
    const { collector, defender } = team.scripts;
    const alone = playFixed({ ...team, scripts: { collector, defender } }, lastWest);
    expect(alone.allDeadTick).toBe(waveTick(76.2));
  });

  // hiding from the 24s healer instead, runner 2 eats next to the trap at 31.2
  it("soft crashes runner 2 on the north-west trap food after an e e start", () => {
    let ateOnNorthWest = false;
    const { deathTicks } = playFixed(BLUE, { runners: "e e", until: 42.0 }, (game) => {
      const second = game.runners.byId(2);
      ateOnNorthWest ||= second?.dying === true && sameTile(second.position, NORTH_WEST_OF_TRAP);
    });
    expect(ateOnNorthWest).toBe(true);
    expect(deathTicks[1]).toBe(waveTick(30.6));
  });

  // 109.2 without the food
  it("takes back the bad food next to the trap when the next call is that food", () => {
    const { allDeadTick } = playFixed(BLUE, { calls: { d: "w t" } });
    expect(allDeadTick).toBe(waveTick(73.8));
  });

  // the main stalls just before the 60.0 spawn check
  it.each(permutations(3, 1).map((moves) => moves.join(" ")))(
    "stays out of sight of the 18s healer and has every runner out by 54.0 on %s",
    (moves) => {
      const results = permutations(2, 1).map((next) =>
        playFixed(BLUE, { runners: `${moves} ${next.join(" ")}`, until: 54.6 }),
      );
      expect(results.flatMap((result) => result.notes).filter((note) => note.label.startsWith("seen"))).toEqual([]);
      expect(new Set(results.map((result) => result.spawnTicks[8]))).toEqual(new Set([waveTick(54.0)]));
    },
  );
});

describe("Blue wave 9 with a broken trap", () => {
  const brokenTrap: FixedWave = {
    runners: "s s w s w w w w w",
    healers: { 4: "h", 5: "c" },
    calls: { c: "g b" },
    until: 130.0,
  };

  // 118.2 without the shots
  it("has the team shoot the runner left", () => {
    const { allDeadTick } = playFixed(BLUE, brokenTrap);
    expect(allDeadTick).toBe(waveTick(94.8));
  });

  it("has the defender feed the runner left if the collector brings no more reds", () => {
    const collector = collectorScript({
      ...blueCollector,
      id: "test-blue-coll-no-finish",
      *run(c, values) {
        yield* stopWhen(() => c.time >= 73.2, blueCollector.run(c, values));
      },
    });
    const team = presetWave(BLUE);
    const scripts = { ...team.scripts, collector: scriptOf(collector) };
    const { allDeadTick } = playFixed({ ...team, scripts }, brokenTrap);
    expect(allDeadTick).toBe(waveTick(118.2));
  });

  it("ends the failed wave once the defender's script has ended", () => {
    const defender = defenderScript({
      ...blueDefender,
      id: "test-blue-def-no-finish",
      *run(d, values) {
        yield* stopWhen(() => d.time >= 78.0, blueDefender.run(d, values));
      },
    });
    const team = presetWave(BLUE);
    const scripts = { ...team.scripts, defender: scriptOf(defender) };
    let lastTick = 0;
    const { allDeadTick } = playFixed({ ...team, scripts }, brokenTrap, ({ ticks }) => {
      lastTick = ticks;
    });
    expect(allDeadTick).toBeNull();
    expect(lastTick).toBe(waveTick(78.0));
  });
});

describe("Blue wave 9's leftovers", () => {
  it("have the collector lure the 8th healer once the main, who holds an rp, calls for it", () => {
    let called = false;
    let lured = false;
    const fixed = { healers: { 7: "h 6 (41,22)" }, until: 120.0 };
    const { waveEndTick } = playFixed(BLUE, fixed, (game) => {
      called ||= game.messages.some(({ text, channel }) => text === "Lure" && channel === "public");
      const target = game.healers.list.find(({ id }) => id === 8)?.target;
      const collector = game.participants.find(({ role }) => role === "collector")!.player;
      lured ||= target?.kind === "player" && target.player === collector;
    });
    expect(called).toBe(true);
    expect(lured).toBe(true);
    expect(waveEndTick).not.toBeNull();
  });

  // without the reds it escapes
  it("include a last runner that finds the mainstack eaten, which gets shot once the others die", () => {
    let lastRunnerHits = 0;
    const fixed = { runners: "s w w w w w s s w", until: 90.0 };
    const { deathTicks } = playFixed(BLUE, fixed, (game) => {
      lastRunnerHits = game.runners.byId(9)?.hits.length ?? lastRunnerHits;
    });
    expect(deathTicks.slice(7)).toEqual([waveTick(73.8), waveTick(78.0)]);
    expect(lastRunnerHits).toBeGreaterThan(0);
  });

  it("include a last healer that wanders off, which the healer player finds", () => {
    const fixed = {
      runners: "s s s w",
      healers: { 5: "h (1,34) 4 s" },
      fighters: { 5: "(56,40)" },
      until: 105.0,
    };
    const result = playFixed(BLUE, fixed);
    expect(noted(result, "went after a healer out of view")).toBe(true);
    expect(result.waveEndTick).toBe(waveTick(102.0));
  });
});
