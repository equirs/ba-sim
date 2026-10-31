import { describe, expect, it } from "vitest";
import type { Game } from "./sim/game";
import { recordWave } from "./sim/scripting/scripted-game";
import { tile } from "./sim/tile";
import { presetWave } from "./sim/scripting/preset";
import { preset } from "./strategies/catalog";
import { Timeline } from "./timeline";

const OPTIONS = { wave: 2, seed: 7, hammerEquipped: true, defenderLevel: 5, runnerMovements: [] };

function stepTo(timeline: Timeline, tick: number): void {
  while (timeline.game.ticks < tick) {
    timeline.step();
  }
}

function snapshot(game: Game) {
  return {
    ticks: game.ticks,
    defender: game.defender.position,
    runners: game.runners.list.map((runner) => [runner.id, runner.position, runner.cycleTick]),
    ground: game.ground.all().length,
    call: game.call,
  };
}

describe("Timeline", () => {
  it("steps back to the same state the wave had on that tick", () => {
    const timeline = new Timeline(OPTIONS);
    timeline.push({ type: "walk", target: tile(36, 30) });
    stepTo(timeline, 34);
    const earlier = snapshot(timeline.game);
    stepTo(timeline, 35);
    timeline.seek(34);
    expect(snapshot(timeline.game)).toEqual(earlier);
  });

  it("replays recorded input when playing on after a rewind", () => {
    const timeline = new Timeline(OPTIONS);
    timeline.push({ type: "walk", target: tile(36, 30) });
    stepTo(timeline, 45);
    const later = snapshot(timeline.game);
    timeline.seek(0);
    stepTo(timeline, 45);
    expect(snapshot(timeline.game)).toEqual(later);
    expect(timeline.latestTick).toBe(45);
  });

  it("drops the recorded future when new input arrives while rewound", () => {
    const timeline = new Timeline(OPTIONS);
    timeline.push({ type: "walk", target: tile(36, 30) });
    stepTo(timeline, 20);
    timeline.seek(5);
    timeline.push({ type: "toggle-run" });
    timeline.step();
    expect(timeline.latestTick).toBe(6);
    timeline.seek(20);
    expect(timeline.game.ticks).toBe(6);
  });

  it("starts over with no history on restart", () => {
    const timeline = new Timeline(OPTIONS);
    stepTo(timeline, 10);
    timeline.restart({ ...OPTIONS, seed: 8 });
    expect(timeline.game.ticks).toBe(0);
    expect(timeline.latestTick).toBe(0);
  });

  it("plays a script's recording as the recorded future, teammates included", () => {
    const options = { ...OPTIONS, wave: 5, runnerMovements: ["s", "s", "s", "s", "w"] };
    const recording = recordWave(options, presetWave(preset("Cape 45s")));
    const timeline = new Timeline(options);
    timeline.restart(options, recording);
    expect(timeline.latestTick).toBe(recording.ticks);
    timeline.seek(recording.ticks);
    expect(timeline.game.runners.allDeadTick).toBe(recording.ticks);
    expect(timeline.game.participants.map(({ role, scroller }) => [role, scroller])).toEqual([
      ["defender", false],
      ["attacker", true],
      ["attacker", false],
    ]);
  });
});
