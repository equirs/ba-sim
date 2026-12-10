import { describe, expect, it } from "vitest";
import { withTrueIds } from "./npc-ids";

const trueIds = {
  healer: (guess: number) => (guess === 5 ? 6 : null),
  runner: (guess: number) => (guess === 2 ? 3 : null),
  fighter: (guess: number) => (guess === 1 ? 2 : null),
  ranger: () => null,
};

describe("withTrueIds", () => {
  it("names the true healer behind a guess in view", () => {
    const feed = { type: "interact", target: { kind: "healer", id: 5, food: "poisoned-worms" } } as const;
    expect(withTrueIds(feed, trueIds)).toEqual({ ...feed, target: { ...feed.target, id: 6 } });
  });

  it("names the true runner an item is used on", () => {
    const use = {
      type: "interact",
      target: { kind: "use", item: "poisoned-worms", on: { kind: "runner", id: 2 } },
    } as const;
    expect(withTrueIds(use, trueIds)).toEqual({ ...use, target: { ...use.target, on: { kind: "runner", id: 3 } } });
  });

  it("names the true fighter an attack is on", () => {
    const attack = { type: "interact", target: { kind: "attack", npc: "fighter", id: 1 } } as const;
    expect(withTrueIds(attack, trueIds)).toEqual({ ...attack, target: { ...attack.target, id: 2 } });
  });

  it("names no healer for a guess out of view", () => {
    const cast = {
      type: "interact",
      target: { kind: "cast", spell: "Wind Strike", npc: { kind: "healer", id: 3 } },
    } as const;
    expect(withTrueIds(cast, trueIds)).toEqual({
      ...cast,
      target: { ...cast.target, npc: { kind: "healer", id: 0 } },
    });
  });

  it("leaves other commands alone", () => {
    const walk = { type: "walk", target: { x: 1, y: 2 } } as const;
    expect(withTrueIds(walk, trueIds)).toBe(walk);
  });
});
