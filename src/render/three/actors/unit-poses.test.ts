import { describe, expect, it } from "vitest";
import { Player } from "../../../sim/player/player";
import { testGame } from "../../../sim/test-game";
import { tile } from "../../../sim/tile";
import type { ActorTurn } from "./actor-turning";
import { toClips } from "../models/model-animations";
import { UnitPoses } from "./unit-poses";

const turn = (walkClip: ActorTurn["walkClip"], turning = false): ActorTurn => ({ radians: 0, turning, walkClip });
const clips = toClips({ stock: { lengths: [60], frames: [[0]] } });

describe("unit poses", () => {
  it("plays the clip the player shows", () => {
    const played = { clip: "stock", seconds: 0.3 } as const;
    const pose = new UnitPoses().player(1, new Player(tile(5, 5)), { clips, played });
    expect(pose).toEqual({ ...played, loop: false });
  });

  it("plays an npc's flinch over its walk, but not over its death", () => {
    const { game } = testGame();
    game.healers.spawnIfRoom(game);
    const healer = game.healers.list[0]!;
    const played = { clip: "hit", seconds: 0.3 } as const;
    expect(new UnitPoses().npc(1, healer, turn("walk"), played)).toEqual({ ...played, loop: false });
    game.ticks = 10;
    game.healers.kill(game, healer);
    expect(new UnitPoses().npc(20, healer, turn(null), played).clip).toBe("death");
  });

  it("walks or runs by the steps taken this tick, looping from when the pose began", () => {
    const { game, input } = testGame();
    const poses = new UnitPoses();
    input.push({ type: "walk", target: tile(33, 26) });
    game.tick();
    expect(poses.player(game.ticks + 0, game.defender, { clips })).toEqual({ clip: "run", seconds: 0, loop: true });
    game.tick();
    expect(poses.player(game.ticks + 0.5, game.defender, { clips }).seconds).toBeCloseTo(0.9);
  });
});

describe("turning poses", () => {
  const moves = toClips({
    stand: { lengths: [1], frames: [[0]] },
    turn: { lengths: [1], frames: [[0]] },
    "walk-left": { lengths: [1], frames: [[0]] },
  });

  it("plays the turn clip for a player standing and turning", () => {
    const { game } = testGame();
    expect(new UnitPoses().player(1, game.defender, { clips: moves }, turn(null, true)).clip).toBe("turn");
    expect(new UnitPoses().player(1, game.defender, { clips: moves }, turn(null)).clip).toBe("stand");
  });

  it("sidesteps a player with their target off to one side, even while running", () => {
    const { game } = testGame();
    game.defender.stepsThisTick = [tile(1, 1), tile(1, 2)];
    expect(new UnitPoses().player(1, game.defender, { clips: moves }, turn("walk-left")).clip).toBe("walk-left");
    expect(new UnitPoses().player(1, game.defender, { clips: moves }, turn("walk")).clip).toBe("run");
  });

  it("plays an NPC's walk when turning on the spot, since penance have no turn clips", () => {
    const { game } = testGame();
    game.healers.spawnIfRoom(game);
    const healer = game.healers.list[0]!;
    expect(new UnitPoses().npc(1, healer, turn(null, true)).clip).toBe("walk");
    expect(new UnitPoses().npc(1, healer, turn(null)).clip).toBe("stand");
  });

  it("stands a dead healer until it has stood still 3 ticks since its last step", () => {
    const { game } = testGame();
    game.healers.spawnIfRoom(game);
    const healer = game.healers.list[0]!;
    game.ticks = 10;
    healer.steppedOn = 9;
    game.healers.kill(game, healer);
    expect(new UnitPoses().npc(11.5, healer).clip).toBe("stand");
    expect(new UnitPoses().npc(12.5, healer)).toEqual({ clip: "death", seconds: expect.closeTo(0.3), loop: false });
    expect(healer.despawnIn).toBe(4);
  });

  it("holds a dead player in their death animation from the tick they died", () => {
    const player = new Player(tile(5, 5));
    player.health.diedOn = 10;
    expect(new UnitPoses().player(12, player, { clips: {} })).toEqual({
      clip: "death",
      seconds: expect.closeTo(1.2),
      loop: false,
    });
  });
});

describe("sequences played over movement", () => {
  const alch = { lengths: [60], seconds: 1.2, frames: [], blends: {} };
  const played = { clip: "high-alch", seconds: 0.6 } as const;

  function caster(steps: number) {
    const player = new Player(tile(5, 5));
    player.stepsThisTick = Array.from({ length: steps }, (_, i) => tile(5, 6 + i));
    return player;
  }

  it("keep the movement pose under them", () => {
    const pose = (steps: number) => new UnitPoses().player(11, caster(steps), { clips: { "high-alch": alch }, played });
    expect(pose(1)).toMatchObject({ clip: "walk", loop: true, over: played });
    expect(pose(0)).toMatchObject({ clip: "stand", loop: true, over: played });
  });
});
