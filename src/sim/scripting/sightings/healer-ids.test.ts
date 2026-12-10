import { describe, expect, it } from "vitest";
import { withTrueHealer } from "./healer-ids";

const trueIds = (guess: number) => (guess === 5 ? 6 : null);

describe("withTrueHealer", () => {
  it("names the true healer behind a guess in view", () => {
    const feed = { type: "interact", target: { kind: "healer", id: 5, food: "poisoned-worms" } } as const;
    expect(withTrueHealer(feed, trueIds)).toEqual({ ...feed, target: { ...feed.target, id: 6 } });
  });

  it("names no healer for a guess out of view", () => {
    const cast = {
      type: "interact",
      target: { kind: "cast", spell: "Wind Strike", npc: { kind: "healer", id: 3 } },
    } as const;
    expect(withTrueHealer(cast, trueIds)).toEqual({
      ...cast,
      target: { ...cast.target, npc: { kind: "healer", id: 0 } },
    });
  });

  it("leaves other commands alone", () => {
    const walk = { type: "walk", target: { x: 1, y: 2 } } as const;
    expect(withTrueHealer(walk, trueIds)).toBe(walk);
  });
});
