import { describe, expect, it } from "vitest";
import type { Command } from "../sim/commands/commands";
import { tile } from "../sim/tile";
import { ReplayedClicks } from "./replayed-clicks";

const DROP: Command = { type: "drop", slot: 3 };
const WALK: Command = { type: "walk", target: tile(30, 20) };
const TELL: Command = { type: "tell", call: "worms" };

const click = (command: Command, opened = false) => ({ kind: "click", command, opened });

describe("replayed clicks", () => {
  it("clicks a tick's commands in order, spread across the tick before it", () => {
    const clicks = new ReplayedClicks();
    const upcoming = [DROP, WALK];
    expect(clicks.update(4, 0, upcoming)).toEqual([click(DROP)]);
    expect(clicks.update(4, 0.3, upcoming)).toEqual([]);
    expect(clicks.update(4, 0.5, upcoming)).toEqual([click(WALK)]);
    expect(clicks.clicked).toEqual([DROP, WALK]);
  });

  it("starts over on the next tick, or a rewind", () => {
    const clicks = new ReplayedClicks();
    const upcoming = [WALK];
    clicks.update(4, 0.9, upcoming);
    expect(clicks.update(2, 0, upcoming)).toEqual([click(WALK)]);
  });

  it("clicks nothing when no commands are recorded", () => {
    expect(new ReplayedClicks().update(4, 0.5, [])).toEqual([]);
  });

  it("opens the next tick's first click during a tick without clicks", () => {
    const clicks = new ReplayedClicks();
    const after = [TELL, WALK];
    expect(clicks.update(4, 0.2, [], after)).toEqual([]);
    expect(clicks.update(4, 0.5, [], after)).toEqual([{ kind: "open", command: TELL }]);
    expect(clicks.update(4, 0.9, [], after)).toEqual([]);
    expect(clicks.update(5, 0, after, [])).toEqual([click(TELL, true)]);
    expect(clicks.update(5, 0.5, after, [])).toEqual([click(WALK)]);
  });

  it("opens nothing ahead when the tick before has clicks", () => {
    expect(new ReplayedClicks().update(4, 0.5, [DROP], [TELL])).toEqual([click(DROP)]);
  });

  it("cancels a menu opened ahead when its click won't come", () => {
    const clicks = new ReplayedClicks();
    clicks.update(4, 0.5, [], [TELL]);
    expect(clicks.update(9, 0, [WALK], [])).toEqual([{ kind: "cancel", command: TELL }, click(WALK)]);
    clicks.update(4, 0.5, [], [TELL]);
    expect(clicks.update(4, 0.6, [], [])).toEqual([{ kind: "cancel", command: TELL }]);
  });
});
