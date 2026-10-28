import { describe, expect, it } from "vitest";
import { waveSeconds } from "../sim/schedule";
import { play, sweep, type SweepResult } from "../sim/scripting/sweep";
import { waveNineSeventyFive, waveNineTeammates } from "./wave-9";

const options = { wave: 9, script: waveNineSeventyFive(), teammates: waveNineTeammates(), depth: 1 };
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
    const alone = play({ ...options, teammates: waveNineTeammates().slice(0, 1) }, "s s s s s s s s w".split(" "));
    expect(end(alone)).toBeCloseTo(76.2);
  });

  it("takes back the food north of the trap at 43.2 when no runner is near it", () => {
    const result = playMovements("s w s s e s s s s");
    expect(noted(result, "took back the food north of the trap")).toBe(true);
    expect(end(result)).toBeCloseTo(73.8);
  });

  it("repairs on the food north of the trap when runners 2 and 6 go west and three runners died by the first repair", () => {
    const result = playMovements("s w s s s w s s s");
    expect(noted(result, "repaired from the north food")).toBe(true);
    expect(end(result)).toBeCloseTo(73.8);
  });

  // the main stalls just before the 60.0 spawn check
  it("stays out of sight of the 18s healer and has every runner out by 54.0", () => {
    const results = sweep({ ...options, runners: 5 });
    expect(results.flatMap((result) => result.notes).filter((note) => note.label.startsWith("seen"))).toEqual([]);
    const finished = results.filter((result) => result.allDeadTick !== null);
    expect(Math.max(...finished.map((result) => waveSeconds(result.spawnTicks[8]!)))).toBeCloseTo(54.0);
  });
});
