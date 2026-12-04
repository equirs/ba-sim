import { describe, expect, it } from "vitest";
import { DEFENDER_DISPENSER } from "../../../sim/arena-layout";
import { Player } from "../../../sim/player/player";
import { testGame } from "../../../sim/test-game";
import { tile } from "../../../sim/tile";
import type { ActorTurn } from "./actor-turning";
import { toClips } from "../models/model-animations";
import { UnitPoses } from "./unit-poses";

// a stock clip of 1.2s, so two ticks
const clips = toClips({ stock: { lengths: [60], frames: [[0]] } });

describe("unit poses", () => {
  it("plays an action from the tick it starts until it ends", () => {
    const { game, input } = testGame();
    const poses = new UnitPoses();
    game.defender.position = DEFENDER_DISPENSER;
    input.push({ type: "interact", target: { kind: "dispenser" } });
    game.tick();
    const pose = poses.player(game.ticks + 0.5, game.defender, clips);
    expect(pose).toMatchObject({ clip: "stock", loop: false });
    expect(pose.seconds).toBeCloseTo(0.3);
    game.tick();
    game.tick();
    expect(poses.player(game.ticks + 0.1, game.defender, clips).clip).toBe("stand");
  });

  it("walks or runs by the steps taken this tick, looping from when the pose began", () => {
    const { game, input } = testGame();
    const poses = new UnitPoses();
    input.push({ type: "walk", target: tile(33, 26) });
    game.tick();
    expect(poses.player(game.ticks + 0, game.defender, clips)).toEqual({ clip: "run", seconds: 0, loop: true });
    game.tick();
    expect(poses.player(game.ticks + 0.5, game.defender, clips).seconds).toBeCloseTo(0.9);
  });
});

describe("turning poses", () => {
  const moves = toClips({
    stand: { lengths: [1], frames: [[0]] },
    turn: { lengths: [1], frames: [[0]] },
    "walk-left": { lengths: [1], frames: [[0]] },
  });
  const turn = (walkClip: ActorTurn["walkClip"], turning = false): ActorTurn => ({ radians: 0, turning, walkClip });

  it("plays the turn clip for a player standing and turning", () => {
    const { game } = testGame();
    expect(new UnitPoses().player(1, game.defender, moves, turn(null, true)).clip).toBe("turn");
    expect(new UnitPoses().player(1, game.defender, moves, turn(null)).clip).toBe("stand");
  });

  it("sidesteps a player with their target off to one side, even while running", () => {
    const { game } = testGame();
    game.defender.stepsThisTick = [tile(1, 1), tile(1, 2)];
    expect(new UnitPoses().player(1, game.defender, moves, turn("walk-left")).clip).toBe("walk-left");
    expect(new UnitPoses().player(1, game.defender, moves, turn("walk")).clip).toBe("run");
  });

  it("plays an NPC's walk when turning on the spot, since penance have no turn clips", () => {
    const { game } = testGame();
    game.healers.spawnIfRoom(game);
    const healer = game.healers.list[0]!;
    expect(new UnitPoses().healer(1, healer, turn(null, true)).clip).toBe("walk");
    expect(new UnitPoses().healer(1, healer, turn(null)).clip).toBe("stand");
  });

  it("stands a dead healer until it has stood still 3 ticks since its last step", () => {
    const { game } = testGame();
    game.healers.spawnIfRoom(game);
    const healer = game.healers.list[0]!;
    game.ticks = 10;
    healer.steppedOn = 9;
    game.healers.kill(game, healer);
    expect(new UnitPoses().healer(11.5, healer).clip).toBe("stand");
    expect(new UnitPoses().healer(12.5, healer)).toEqual({ clip: "death", seconds: expect.closeTo(0.3), loop: false });
    expect(healer.despawnIn).toBe(4);
  });

  it("holds a dead player in their death animation from the tick they died", () => {
    const player = new Player(tile(5, 5));
    player.health.diedOn = 10;
    expect(new UnitPoses().player(12, player, {})).toEqual({
      clip: "death",
      seconds: expect.closeTo(1.2),
      loop: false,
    });
  });
});

describe("sequences played over movement", () => {
  const blended = toClips({
    "high-alch": { lengths: [60], frames: [], blends: { stand: [[[0]]], walk: [[[0]]] } },
    walk: { lengths: [30], frames: [[0]] },
    stand: { lengths: [30], frames: [[0]] },
  });

  function caster(steps: number) {
    const player = new Player(tile(5, 5));
    player.appearance.animation = { kind: "high-alch", tick: 10 };
    player.stepsThisTick = Array.from({ length: steps }, (_, i) => tile(5, 6 + i));
    return player;
  }

  it("keeps the movement pose under the sequence", () => {
    const pose = new UnitPoses().player(11, caster(1), blended);
    expect(pose.clip).toBe("walk");
    expect(pose.over).toEqual({ clip: "high-alch", seconds: expect.closeTo(0.6) });
  });

  it("stands under the sequence when not moving", () => {
    expect(new UnitPoses().player(10, caster(0), blended).clip).toBe("stand");
  });

  it("ends when the sequence does", () => {
    expect(new UnitPoses().player(13, caster(0), blended).over).toBeUndefined();
  });
});
