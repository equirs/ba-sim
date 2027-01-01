import { describe, expect, it } from "vitest";
import { tile } from "../../sim/tile";
import { NpcWalk } from "./npc-walk";

// the model's x after each tick of an npc that steps east on the first `steps` ticks, held for the cycles given
function walkEast(steps: number, ticks: number, [from, to]: readonly [number, number]): number[] {
  const walk = new NpcWalk({ x: 0.5, y: 0.5 });
  return Array.from({ length: ticks }, (_, tick) => {
    const step = tick < steps ? { tick, from: tile(tick, 0), to: tile(tick + 1, 0) } : undefined;
    const held = (progress: number) => {
      const cycle = Math.round((tick + progress) * 30);
      return cycle >= from && cycle < to;
    };
    walk.play(step, held);
    return walk.motion.at.x - 0.5;
  });
}

describe("an npc's model", () => {
  it("walks a tile a tick", () => {
    expect(walkEast(3, 4, [0, 0])).toEqual([1, 2, 3, 3]);
  });

  it("stops while an animation holds it, then catches up at twice the pace", () => {
    const [first, second, third, , fifth] = walkEast(5, 6, [15, 45]);
    expect(first).toBeCloseTo(0.5);
    // half a tile takes 8 cycles at 8 fine units, and then a walked one begins
    expect(second).toBeCloseTo(1 + 7 / 30, 1);
    expect(third).toBeGreaterThan(second! + 1);
    expect(fifth).toBeGreaterThan(4);
    expect(walkEast(5, 6, [15, 45]).at(-1)).toBe(5);
  });

  it("finishes its last tile at a walk", () => {
    const [held, walked] = walkEast(1, 2, [0, 30]);
    expect([held, walked]).toEqual([0, 1]);
  });

  // a paused wave draws each tick at its end
  it("is still on its step as the tick ends", () => {
    const walk = new NpcWalk({ x: 0.5, y: 0.5 });
    const step = { tick: 0, from: tile(0, 0), to: tile(1, 0) };
    walk.play(step, () => false);
    expect(walk.motion).toEqual({ at: { x: 1.5, y: 0.5 }, step, lastStep: step });
    walk.play(undefined, () => false);
    expect(walk.motion).toEqual({ at: { x: 1.5, y: 0.5 }, step: null, lastStep: step });
  });

  it("only steps while it moves", () => {
    const walk = new NpcWalk({ x: 0.5, y: 0.5 });
    const step = { tick: 0, from: tile(0, 0), to: tile(1, 0) };
    walk.play(step, () => true, 0.5);
    expect(walk.motion.step).toBeNull();
    walk.play(undefined, () => false, 0.5);
    expect(walk.motion.step).toEqual(step);
  });
});
