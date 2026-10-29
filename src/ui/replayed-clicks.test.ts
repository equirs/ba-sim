import { describe, expect, it } from "vitest";
import type { Command } from "../sim/commands";
import { tile } from "../sim/tile";
import { ReplayedClicks } from "./replayed-clicks";

const DROP: Command = { type: "drop", slot: 3 };
const WALK: Command = { type: "walk", target: tile(30, 20) };

describe("replayed clicks", () => {
  it("clicks a tick's commands in order, spread across the tick before it", () => {
    const clicks = new ReplayedClicks();
    const upcoming = [DROP, WALK];
    expect(clicks.update(4, 0, upcoming)).toEqual([DROP]);
    expect(clicks.update(4, 0.3, upcoming)).toEqual([]);
    expect(clicks.update(4, 0.5, upcoming)).toEqual([WALK]);
    expect(clicks.clicked).toEqual([DROP, WALK]);
  });

  it("starts over on the next tick, or a rewind", () => {
    const clicks = new ReplayedClicks();
    const upcoming = [WALK];
    clicks.update(4, 0.9, upcoming);
    expect(clicks.update(2, 0, upcoming)).toEqual([WALK]);
  });

  it("clicks nothing when no commands are recorded", () => {
    expect(new ReplayedClicks().update(4, 0.5, [])).toEqual([]);
  });
});
