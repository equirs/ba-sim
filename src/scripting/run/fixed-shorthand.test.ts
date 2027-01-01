import { describe, expect, it } from "vitest";
import { FOODS } from "../../sim/items/items";
import { tile } from "../../sim/tile";
import { ATTACK_STYLES } from "../../sim/wave/calls";
import { waveTick } from "../../sim/wave/schedule";
import {
  formatCall,
  formatMisses,
  formatNpcChoice,
  formatRunners,
  parseCalls,
  parseMisses,
  parseNpc,
} from "./fixed-shorthand";

describe("an npc's shorthand", () => {
  it("names players, runners and tiles to roam to", () => {
    expect(parseNpc("s 2 d (30,45) 48.0(-3,9)")).toEqual([
      { kind: "player", player: "second" },
      { kind: "runner", runner: 2 },
      { kind: "player", player: "defender" },
      { kind: "roam", to: tile(30, 45) },
      { kind: "roam", to: tile(-3, 9), on: waveTick(48.0) },
    ]);
  });

  it("writes back what it reads", () => {
    const text = "m 1 h 12 c (30,45) 48.6(-3,9)";
    expect(parseNpc(text).map(formatNpcChoice).join(" ")).toBe(text);
  });

  it("rejects anything else", () => {
    expect(() => parseNpc("d 2a")).toThrow(`"2a" isn't a player, a runner or a tile`);
  });
});

describe("runner shorthand", () => {
  it("gives south to a runner without moves, and leaves out the last ones", () => {
    expect(formatRunners(["w", "", "ee", "", ""])).toBe("w s ee");
    expect(formatRunners(["", ""])).toBe("");
  });
});

describe("miss shorthand", () => {
  it("names fighters and rangers", () => {
    const [ranger, fighter] = [
      { kind: "ranger", id: 7 },
      { kind: "fighter", id: 2 },
    ];
    expect(parseMisses("r7 f2x3")).toEqual([ranger, fighter, fighter, fighter]);
    expect(() => parseMisses("h1")).toThrow(`"h1" isn't a fighter or ranger`);
    expect(() => parseMisses("f2x0")).toThrow(`"f2x0" isn't a fighter or ranger`);
  });

  it("counts misses on the same fighter or ranger together", () => {
    expect(formatMisses(parseMisses("f2 r7 f2"))).toBe("f2x2 r7");
  });
});

describe("call shorthand", () => {
  it("matches calls by the start of their names", () => {
    expect(parseCalls({ a: "acc def", h: "m t", c: "red", d: "w" })).toEqual({
      attacker: ["accurate", "defensive"],
      healer: ["poisoned-meat", "poisoned-tofu"],
      collector: ["red-egg"],
      defender: ["worms"],
    });
  });

  it("rejects a start that two calls share, and a call that repeats", () => {
    expect(() => parseCalls({ a: "a" })).toThrow(`"a" must match one of accurate`);
    expect(() => parseCalls({ d: "t t" })).toThrow("calls always change");
  });

  it("writes the shortest start that matches one call", () => {
    expect(ATTACK_STYLES.map((style) => formatCall(style, ATTACK_STYLES))).toEqual(["ac", "ag", "d", "c"]);
    expect(formatCall("tofu", FOODS)).toBe("t");
  });
});
