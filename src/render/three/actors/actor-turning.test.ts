import { describe, expect, it } from "vitest";
import { tile } from "../../../sim/tile";
import { ActorTurning, angleToward, stepAngle, walkClipFor } from "./actor-turning";
import { stepAt } from "../../motion/interpolate";

const AT = { x: 10.5, y: 10.5 };
const EAST = { from: tile(10, 10), to: tile(11, 10) };
const WEST = { from: tile(10, 10), to: tile(9, 10) };

describe("angles", () => {
  it("matches the client's step directions", () => {
    const angle = (dx: number, dy: number) => stepAngle({ from: tile(5, 5), to: tile(5 + dx, 5 + dy) });
    expect(angle(0, -1)).toBe(0);
    expect(angle(-1, -1)).toBe(256);
    expect(angle(-1, 0)).toBe(512);
    expect(angle(-1, 1)).toBe(768);
    expect(angle(0, 1)).toBe(1024);
    expect(angle(1, 1)).toBe(1280);
    expect(angle(1, 0)).toBe(1536);
    expect(angle(1, -1)).toBe(1792);
  });

  it("keeps the old angle with nothing to face", () => {
    expect(angleToward(0, 0, 7)).toBe(7);
  });

  it("faces a target at any angle", () => {
    expect(angleToward(1, -2, 0)).toBe(1897);
  });
});

describe("walk clips", () => {
  it("picks by the travel's angle from the way the model faces", () => {
    expect(walkClipFor(0, 0)).toBe("walk");
    expect(walkClipFor(256, 0)).toBe("walk");
    expect(walkClipFor(500, 0)).toBe("walk-right");
    expect(walkClipFor(1548, 0)).toBe("walk-left");
    expect(walkClipFor(1024, 0)).toBe("walk-back");
  });
});

describe("actor turning", () => {
  it("snaps an actor seen for the first time", () => {
    const turn = new ActorTurning().update({}, { at: AT, step: EAST }, 10);
    expect(turn.turning).toBe(false);
    expect(turn.walkClip).toBe("walk");
    expect(turn.radians).toBeCloseTo(-1.5 * Math.PI);
  });

  it("takes 32 cycles to turn around, at 32 units a cycle", () => {
    const [turning, actor] = [new ActorTurning(), {}];
    turning.update(actor, { at: AT, step: EAST }, 10);
    const during = turning.update(actor, { at: AT, step: WEST }, 10 + 31 / 30);
    expect(during.turning).toBe(true);
    const after = turning.update(actor, { at: AT, step: WEST }, 10 + 33 / 30);
    expect(after.turning).toBe(false);
    expect(after.radians).toBeCloseTo(-0.5 * Math.PI);
  });

  it("prefers a target over the way it steps, and sidesteps toward it", () => {
    const [turning, actor] = [new ActorTurning(), {}];
    const goal = { at: AT, faceActor: { x: AT.x, y: AT.y + 2 }, step: EAST };
    turning.update(actor, goal, 10);
    const turn = turning.update(actor, goal, 10.1);
    expect(turn.radians).toBeCloseTo(-Math.PI);
    expect(turn.walkClip).toBe("walk-right");
  });

  it("prefers a faced tile over a target", () => {
    const turn = new ActorTurning().update(
      {},
      { at: AT, faceTile: { x: AT.x + 1, y: AT.y }, faceActor: { x: AT.x, y: AT.y + 2 } },
      10,
    );
    expect(turn.radians).toBeCloseTo(-1.5 * Math.PI);
  });

  it("faces its last step after a jump in time", () => {
    const [turning, actor] = [new ActorTurning(), {}];
    const still = { at: AT, step: null };
    expect(turning.update(actor, { ...still, lastStep: EAST }, 10).radians).toBeCloseTo(-1.5 * Math.PI);
    expect(turning.update(actor, { ...still, lastStep: WEST }, 20).radians).toBeCloseTo(-0.5 * Math.PI);
  });

  it("keeps its last orientation with nothing to face", () => {
    const [turning, actor] = [new ActorTurning(), {}];
    turning.update(actor, { at: AT, step: EAST }, 10);
    expect(turning.update(actor, { at: AT }, 11).radians).toBeCloseTo(-1.5 * Math.PI);
  });

  it("snaps after a jump in time, instead of showing a turn", () => {
    const [turning, actor] = [new ActorTurning(), {}];
    turning.update(actor, { at: AT, step: EAST }, 10);
    expect(turning.update(actor, { at: AT, step: WEST }, 5).turning).toBe(false);
  });
});

describe("step at", () => {
  it("splits a tick between two steps", () => {
    const steps = [tile(1, 0), tile(2, 0)];
    expect(stepAt(tile(0, 0), steps, 0.2)).toEqual({ from: tile(0, 0), to: tile(1, 0) });
    expect(stepAt(tile(0, 0), steps, 0.8)).toEqual({ from: tile(1, 0), to: tile(2, 0) });
    expect(stepAt(tile(0, 0), [], 0.5)).toBeNull();
  });
});
