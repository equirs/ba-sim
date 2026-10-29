import { describe, expect, it } from "vitest";
import { DEFENDER_DISPENSER } from "../../sim/arena-layout";
import { testGame } from "../../sim/test-game";
import { tile } from "../../sim/tile";
import { toClips } from "./model-animations";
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
    const pose = poses.player(game, game.defender, 0.5, clips);
    expect(pose).toMatchObject({ clip: "stock", loop: false });
    expect(pose.seconds).toBeCloseTo(0.3);
    game.tick();
    game.tick();
    expect(poses.player(game, game.defender, 0.1, clips).clip).toBe("stand");
  });

  it("walks or runs by the steps taken this tick, looping from when the pose began", () => {
    const { game, input } = testGame();
    const poses = new UnitPoses();
    input.push({ type: "walk", target: tile(33, 26) });
    game.tick();
    expect(poses.player(game, game.defender, 0, clips)).toEqual({ clip: "run", seconds: 0, loop: true });
    game.tick();
    expect(poses.player(game, game.defender, 0.5, clips).seconds).toBeCloseTo(0.9);
  });
});
