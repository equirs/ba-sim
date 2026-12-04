import { describe, expect, it } from "vitest";
import type { Game, Role } from "./sim/game";
import type { Player } from "./sim/player/player";
import { HAMMER_SPAWN } from "./sim/arena-layout";
import type { Script } from "./sim/scripting/script";
import { recordWave, type Team } from "./sim/scripting/scripted-game";
import { tile, type Tile } from "./sim/tile";
import { presetWave } from "./sim/scripting/preset";
import { playOut } from "./sim/scripting/wave-run";
import { preset } from "./strategies/catalog";
import { Timeline } from "./timeline";

const OPTIONS = { wave: 2, seed: 7, hammerEquipped: true, defenderLevel: 5, runnerMovements: [] };
// the cape's attackers fight, and the wave ends once its healers die
const CAPE_OPTIONS = { ...OPTIONS, wave: 5, runnerMovements: ["s", "s", "s", "s", "w"], spawnCombatNpcs: true };

function stepTo(timeline: Timeline, tick: number): void {
  while (timeline.game.ticks < tick) {
    timeline.step();
  }
}

function playerWithRole(timeline: Timeline, role: Role): Player {
  return timeline.game.participants.find((participant) => participant.role === role)!.player;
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

  it("applies a late click a tick later, ahead of clicks made after it", () => {
    const timeline = new Timeline(OPTIONS);
    stepTo(timeline, 3);
    const start = timeline.player.position;
    timeline.clicksLate = () => true;
    timeline.push({ type: "walk", target: tile(start.x, start.y + 3) });
    timeline.clicksLate = () => false;
    expect(timeline.pending).toHaveLength(1);
    timeline.step();
    expect(timeline.player.position).toEqual(start);
    timeline.push({ type: "walk", target: tile(start.x + 3, start.y) });
    timeline.step();
    expect(timeline.player.position).not.toEqual(start);
    expect(timeline.player.destination).toEqual(tile(start.x + 3, start.y));
  });

  it("starts over with no history on restart", () => {
    const timeline = new Timeline(OPTIONS);
    stepTo(timeline, 10);
    timeline.restart({ ...OPTIONS, seed: 8 });
    expect(timeline.game.ticks).toBe(0);
    expect(timeline.latestTick).toBe(0);
  });

  it("plays a script's recording as the recorded future, teammates included", () => {
    const options = { ...CAPE_OPTIONS };
    const wave = presetWave(preset("Cape"));
    const recording = recordWave(options, wave);
    const timeline = new Timeline(options);
    expect(timeline.restart(options, wave)).toEqual(recording);
    expect(timeline.latestTick).toBe(recording.ticks);
    timeline.seek(recording.ticks);
    expect(timeline.game.waveEndTick).toBe(recording.ticks);
    expect(timeline.game.participants.map(({ role, scroller }) => [role, scroller])).toEqual([
      ["defender", false],
      ["attacker", true],
      ["attacker", false],
      ["healer", false],
      ["collector", false],
    ]);
  });

  it("reports the runners dead for the whole branch, until new input changes it", () => {
    const options = { ...OPTIONS, wave: 5, runnerMovements: ["s", "s", "s", "s", "w"] };
    const timeline = new Timeline(options);
    expect(timeline.allRunnersDead).toBe(false);
    timeline.restart(options, presetWave(preset("Cape")));
    expect(timeline.allRunnersDead).toBe(true);
    timeline.seek(0);
    expect(timeline.allRunnersDead).toBe(true);
    timeline.push({ type: "walk", target: tile(36, 30) });
    timeline.step();
    expect(timeline.allRunnersDead).toBe(false);
  });

  it("runs teammate scripts live, so they react to new input", () => {
    // a collector who walks off once the hammer is taken
    const walksOff: Script = function* (c) {
      yield* c.waitUntil(() => c.game.groundAt(HAMMER_SPAWN).length === 0);
      yield* c.walkTo(tile(30, 20));
    };
    const wave: Team = {
      scripts: {
        collector: walksOff,
        defender: function* () {
          yield [];
        },
      },
    };
    const timeline = new Timeline(OPTIONS);
    timeline.restart(OPTIONS, wave);
    const collector = () => playerWithRole(timeline, "collector").position;
    const start = collector();
    timeline.push({ type: "interact", target: { kind: "ground-item", tile: HAMMER_SPAWN, item: "hammer" } });
    stepTo(timeline, 60);
    expect(collector()).toEqual(tile(30, 20));
    timeline.seek(0);
    timeline.push({ type: "toggle-run" });
    stepTo(timeline, 60);
    expect(collector()).toEqual(start);
  });

  it("keeps a script's clicks from before you take over its seat", () => {
    const options = { ...OPTIONS, wave: 5, runnerMovements: ["s", "s", "s", "s", "w"] };
    const timeline = new Timeline(options);
    timeline.restart(options, presetWave(preset("Cape")));
    stepTo(timeline, 30);
    const before = snapshot(timeline.game);
    timeline.push({ type: "walk", target: tile(36, 30) });
    timeline.step();
    timeline.seek(0);
    timeline.seek(30);
    expect(snapshot(timeline.game)).toEqual(before);
    expect(timeline.latestTick).toBe(31);
  });

  it("sends input to the seat you play, while other seats replay their clicks", () => {
    const timeline = new Timeline(OPTIONS);
    timeline.push({ type: "walk", target: tile(36, 30) });
    timeline.step();
    timeline.play("healer");
    expect(timeline.player).toBe(playerWithRole(timeline, "healer"));
    timeline.push({ type: "walk", target: tile(30, 20) });
    stepTo(timeline, 40);
    timeline.seek(0);
    stepTo(timeline, 40);
    expect(playerWithRole(timeline, "defender").position).toEqual(tile(36, 30));
    expect(playerWithRole(timeline, "healer").position).toEqual(tile(30, 20));
  });

  it("keeps a seat's script when its input is dropped by a rewind", () => {
    const timeline = new Timeline(CAPE_OPTIONS);
    const recording = timeline.restart(CAPE_OPTIONS, presetWave(preset("Cape")))!;
    stepTo(timeline, 30);
    timeline.push({ type: "walk", target: tile(36, 30) });
    timeline.seek(0);
    timeline.seek(recording.ticks);
    expect(timeline.game.waveEndTick).toBe(recording.ticks);
  });

  it("seats an idle player in every slot of the scroll order", () => {
    const timeline = new Timeline(OPTIONS);
    timeline.restart(OPTIONS, { scrollOrder: "ACHLD" });
    stepTo(timeline, 10);
    expect(timeline.game.participants.map(({ role }) => role)).toEqual([
      "defender",
      "attacker",
      "collector",
      "healer",
      "collector",
    ]);
    timeline.play("leech");
    expect(timeline.player.position).toEqual(timeline.game.layout.startSlots[3]);
    expect(() => timeline.play("2nd attacker")).toThrow();
  });

  it("exports the clicks of the seat you play", () => {
    const timeline = new Timeline(OPTIONS);
    timeline.play("main attacker");
    timeline.push({ type: "stall", stall: "uri-emote" });
    stepTo(timeline, 3);
    const source = timeline.scriptSource();
    expect(source).toContain(`role: "attacker",`);
    expect(source).toContain(`yield* d.send(d.clicks.uriTransform());`);
  });

  it("replays scripts' logged clicks while scrubbing, and re-runs them only when the branch changes", () => {
    let runs = 0;
    const walksOff: Script = function* (c) {
      runs++;
      yield* c.waitUntil(() => c.game.groundAt(HAMMER_SPAWN).length === 0);
      yield* c.walkTo(tile(30, 20));
    };
    const wave: Team = {
      scripts: {
        collector: walksOff,
        defender: function* () {
          yield [];
        },
      },
    };
    const timeline = new Timeline(OPTIONS);
    timeline.restart(OPTIONS, wave);
    expect(runs).toBe(1);
    for (const tick of [100, 3, 250, 0, 600]) {
      timeline.seek(tick);
    }
    stepTo(timeline, 600);
    expect(runs).toBe(1);
    timeline.seek(10);
    timeline.push({ type: "interact", target: { kind: "ground-item", tile: HAMMER_SPAWN, item: "hammer" } });
    timeline.step();
    expect(runs).toBe(2);
    stepTo(timeline, 60);
    expect(playerWithRole(timeline, "collector").position).toEqual(tile(30, 20));
  });

  it("replaces one seat's script and keeps the shown tick and the other seats' clicks", () => {
    const walker = (to: Tile): Team => {
      const walk: Script = (c) => c.walkTo(to);
      return { scripts: { collector: walk } };
    };
    const timeline = new Timeline(OPTIONS);
    timeline.restart(OPTIONS, walker(tile(30, 20)));
    timeline.seek(5);
    timeline.play("defender");
    timeline.push({ type: "walk", target: tile(36, 30) });
    stepTo(timeline, 40);
    const defender = timeline.game.defender.position;
    timeline.replaceScript("collector", walker(tile(28, 22)));
    expect(timeline.game.ticks).toBe(40);
    expect(timeline.game.defender.position).toEqual(defender);
    timeline.seek(timeline.latestTick);
    expect(playerWithRole(timeline, "collector").position).toEqual(tile(28, 22));
  });

  it("replays a wave played only by hand as far as it was played", () => {
    const timeline = new Timeline(OPTIONS);
    timeline.push({ type: "walk", target: tile(36, 30) });
    stepTo(timeline, 30);
    timeline.seek(10);
    timeline.replaceScript("collector", {});
    expect(timeline.game.ticks).toBe(10);
    expect(timeline.latestTick).toBe(30);
  });

  it("replays a preset's wave exactly as it played, eggs included", () => {
    const options = {
      ...OPTIONS,
      wave: 6,
      seed: 3,
      runnerMovements: ["s", "s", "s", "s", "s", "s"],
      spawnCombatNpcs: true,
    };
    const timeline = new Timeline(options);
    const last = timeline.restart(options, presetWave(preset("57s")))!.ticks;
    timeline.seek(last);
    const played = timeline.game.healers.deathTicks();
    timeline.seek(last - 1);
    timeline.seek(last);
    expect(timeline.game.healers.deathTicks()).toEqual(played);
    timeline.seek(last - 1);
    const replayed = timeline.game.healers.deathTicks();
    expect(replayed).toEqual(played.map((tick) => (tick !== null && tick <= last - 1 ? tick : null)));
  });

  it("adopts a run played out elsewhere as the same wave a restart plays", () => {
    const options = { ...CAPE_OPTIONS, seed: 4 };
    const team = presetWave(preset("Cape"));
    const restarted = new Timeline(options);
    const recording = restarted.restart(options, team, "healer")!;
    const adopted = new Timeline(options);
    // a worker's run arrives as a structured clone
    const run = structuredClone(playOut(options, team));
    expect(adopted.adopt(options, team, "healer", run)).toEqual(recording);
    expect(adopted.latestTick).toBe(restarted.latestTick);
    expect(adopted.traces).toEqual(restarted.traces);
    for (const tick of [0, 20, recording.ticks]) {
      restarted.seek(tick);
      adopted.seek(tick);
      expect(snapshot(adopted.game)).toEqual(snapshot(restarted.game));
      expect(adopted.scriptMarks).toEqual(restarted.scriptMarks);
    }
  });

  it("takes the live scripts back for a tick past an adopted run's end", () => {
    const options = { ...CAPE_OPTIONS, seed: 4 };
    const team = presetWave(preset("Cape"));
    const timeline = new Timeline(options);
    const { ticks } = timeline.adopt(options, team, "healer", playOut(options, team));
    timeline.seek(ticks);
    timeline.step();
    expect(timeline.latestTick).toBe(ticks + 1);
  });
});
