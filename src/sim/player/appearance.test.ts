import { describe, expect, it } from "vitest";
import { tile } from "../tile";
import { PlayerAppearance, type ActionAnimation } from "./appearance";

const STEP = { previousPosition: tile(5, 5), position: tile(5, 6), stepsThisTick: [tile(5, 6)] };

function played(...kinds: ActionAnimation[]): PlayerAppearance {
  const appearance = new PlayerAppearance();
  kinds.forEach((kind, tick) => appearance.play(kind, tick));
  return appearance;
}

describe("a player's action animations", () => {
  it("keep the last few ticks' ones, oldest first", () => {
    const appearance = played("attack", "drink");
    expect(appearance.animation).toEqual({ kind: "drink", tick: 1 });
    expect(appearance.animations.map(({ kind }) => kind)).toEqual(["attack", "drink"]);
    appearance.play("attack", 10);
    expect(appearance.animations.map(({ tick }) => tick)).toEqual([1, 10]);
  });

  it.each(["attack", "spec", "drink", "load", "use-vial"] as const)("play on over a step: %s", (kind) => {
    const appearance = played(kind);
    appearance.stepped();
    expect(appearance.animation?.kind).toBe(kind);
  });

  it.each(["stock", "convert", "wield"] as const)("end on a step, with any before them: %s", (kind) => {
    const appearance = played("attack", kind);
    appearance.stepped();
    expect(appearance.animations).toEqual([]);
  });

  it("hold the model for the length of the ones that don't blend with movement", () => {
    const appearance = played("load");
    appearance.endTick(STEP, 0);
    expect(appearance.heldWalk).toMatchObject({ startedOn: 0, cycles: 46, from: tile(5, 5) });
    const attacker = played("attack");
    attacker.endTick(STEP, 0);
    expect(attacker.heldWalk).toBeNull();
  });
});
