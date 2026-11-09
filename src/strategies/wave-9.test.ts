import { describe, expect, it } from "vitest";
import { waveSeconds } from "../sim/schedule";
import { recordWave } from "../sim/scripting/scripted-game";
import { presetWave } from "../sim/scripting/preset";
import { play, sweep, type SweepResult } from "../sim/scripting/sweep";
import { preset } from "./catalog";

const options = { ...presetWave(preset("75s")), depth: 1 };
const end = ({ allDeadTick }: SweepResult) => (allDeadTick === null ? null : waveSeconds(allDeadTick));
const playMovements = (movements: string) => play(options, movements.split(" "));
const noted = (result: SweepResult, label: string) => result.notes.some((note) => note.label === label);

describe("75s wave 9", () => {
  it("kills every runner by 73.8 when they all go south", () => {
    expect(end(playMovements("s s s s s s s s s"))).toBeCloseTo(73.8);
  });

  it("multikills a last west runner by 75.0 with the 2a, which takes until 76.2 without one", () => {
    const withTwoA = playMovements("s s s s s s s s w");
    expect(noted(withTwoA, "2a holding the trap food")).toBe(true);
    expect(end(withTwoA)).toBeCloseTo(75.0);
    const alone = play(
      { ...options, scripts: { collector: options.scripts.collector, defender: options.scripts.defender } },
      "s s s s s s s s w".split(" "),
    );
    expect(end(alone)).toBeCloseTo(76.2);
  });

  it("takes back the food north of the trap at 43.2 when no runner is near it", () => {
    const result = playMovements("s w s e e s s s s");
    expect(noted(result, "took back the food north of the trap")).toBe(true);
    expect(end(result)).toBeCloseTo(73.8);
  });

  it("blocks runner 5's crash south of the trap and repairs after runner 6 dies on the north food", () => {
    const result = playMovements("s w e e s s s s s");
    expect(noted(result, "blocked a crash south")).toBe(true);
    expect(noted(result, "repaired the trap after the north food")).toBe(true);
    expect(end(result)).toBeCloseTo(73.8);
  });

  it.each(["w w s e s w s e s", "s w e s s w s s s"])(
    "takes back a relure food when only four runners are left (%s)",
    (movements) => {
      const result = playMovements(movements);
      expect(noted(result, "took back a relure food")).toBe(true);
      expect(end(result)).toBeCloseTo(73.8);
    },
  );

  // seed 7 rolls the crash that taking back the north food would cause
  it("repairs on food east of the trap after an x w s s start", () => {
    const result = play({ ...options, seed: 7 }, "s w s s e s s s s".split(" "));
    expect(noted(result, "repaired on the food east of the trap")).toBe(true);
    expect(end(result)).toBeCloseTo(73.8);
  });

  it("ends a failed wave when the trap breaks after the defender's script has ended", () => {
    const runnerMovements = "s s s s w w w w w".split(" ");
    const recording = recordWave(
      { wave: 9, seed: 1, hammerEquipped: true, defenderLevel: 5, runnerMovements },
      options,
    );
    expect(recording.allRunnersDead).toBe(false);
    expect(waveSeconds(recording.ticks)).toBeCloseTo(76.2);
  });

  // the main stalls just before the 60.0 spawn check
  it("stays out of sight of the 18s healer and has every runner out by 54.0", () => {
    const results = sweep({ ...options, runners: 5 });
    expect(results.flatMap((result) => result.notes).filter((note) => note.label.startsWith("seen"))).toEqual([]);
    const finished = results.filter((result) => result.allDeadTick !== null);
    expect(Math.max(...finished.map((result) => waveSeconds(result.spawnTicks[8]!)))).toBeCloseTo(54.0);
  });
});
