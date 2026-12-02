import { describe, expect, it } from "vitest";
import { tickAtOrAfter, type CodeState, type CodeStatus } from "./code-status";
import { codeStatuses, type CodeAims } from "./code-statuses";
import { parseCode } from "./code-text";

const state = (changes: Partial<CodeState> = {}): CodeState => ({
  call: 0,
  callStarts: [0, 50, 100],
  tick: 20,
  spawned: 2,
  deaths: [null, null],
  poisonDeaths: [null, null],
  poisonedLate: [false, false],
  foods: [],
  ...changes,
});
const food = (healer: number, tick: number, call = 0) => ({ healer, tick, call });

// the statuses of the healer's cell on each call's line, by piece
const statusesOf = (
  text: string,
  healer: number,
  changes: Partial<CodeState> = {},
  aims: Partial<CodeAims> = {},
): CodeStatus[][] => {
  const { rows } = parseCode(text);
  const statuses = codeStatuses(rows, state(changes), { end: null, latePoison: [], ...aims });
  return rows.flatMap((row, r) => (row.kind === "call" ? [statuses[r]![healer - 1]!] : []));
};

describe("codeStatuses", () => {
  it("shows owed foods as pending, and a healer not out yet as none", () => {
    expect(statusesOf("2 5", 1)).toEqual([["pending"]]);
    expect(statusesOf("2 5", 2, { spawned: 1 })).toEqual([["none"]]);
  });

  it("shows enough foods as done, and too few as missed once the call is over", () => {
    const foods = [food(1, 10), food(1, 30), food(2, 25)];
    expect(statusesOf("2 5", 1, { foods })).toEqual([["done"]]);
    expect(statusesOf("2 5", 2, { foods, call: 1 })).toEqual([["missed"]]);
  });

  it("counts only the call's own foods, and shows nothing for a later call", () => {
    const foods = [food(1, 10), food(1, 60, 1)];
    expect(statusesOf("2\n1", 1, { foods, call: 1 })).toEqual([["missed"], ["done"]]);
    expect(statusesOf("2\n1", 1)).toEqual([["pending"], ["none"]]);
  });

  it("checks the last counted food of a (t) at or after the time", () => {
    // the 6s's 2nd food at or after 18.0 (tick 30)
    expect(statusesOf("2(18)", 1, { foods: [food(1, 10), food(1, 30)] })).toEqual([["done", "done"]]);
    expect(statusesOf("2(18)", 1, { foods: [food(1, 10), food(1, 29)] })).toEqual([["done", "missed"]]);
    expect(statusesOf("2(18)", 1, { foods: [food(1, 10)] })).toEqual([["pending", "pending"]]);
  });

  it("checks the rp of a [t] strictly before the time, and misses once the time comes without it", () => {
    expect(statusesOf("2[18]", 1, { foods: [food(1, 29), food(1, 35)] })).toEqual([["done", "done"]]);
    expect(statusesOf("2[18]", 1, { foods: [food(1, 30)] })).toEqual([["pending", "missed"]]);
    expect(statusesOf("2[18]", 1, { tick: 29 })).toEqual([["pending", "pending"]]);
    expect(statusesOf("2[18]", 1, { tick: 30 })).toEqual([["pending", "missed"]]);
  });

  it("misses a healer that died short before the last call, unless it died before the call", () => {
    const short = { call: 1, foods: [food(1, 10)], deaths: [45, null] };
    expect(statusesOf("2\n1\n0", 1, short)).toEqual([["missed"], ["none"], ["none"]]);
    expect(statusesOf("spam\n0", 1, short)).toEqual([["done"], ["none"]]);
  });

  it("needs no more food for a dead healer, and spam until it dies", () => {
    expect(statusesOf("2 5", 2, { deaths: [null, 40] })).toEqual([["done"]]);
    expect(statusesOf("spam", 1)).toEqual([["pending"]]);
    expect(statusesOf("spam", 1, { deaths: [70, null] })).toEqual([["done"]]);
  });
});

describe("codeStatuses on a continued line", () => {
  it("counts the foods after the line above's, with the first of them as the rp", () => {
    // 1, then 2 more with the rp strictly before 18.0 (tick 30)
    expect(statusesOf("1\n+2[18]", 1, { foods: [food(1, 10), food(1, 20)] })[1]).toEqual(["pending", "done"]);
    expect(statusesOf("1\n+2[18]", 1, { foods: [food(1, 29), food(1, 30)] })[1]).toEqual(["pending", "missed"]);
  });
});

describe("codeStatuses with alternatives", () => {
  it("shows the best alternative throughout", () => {
    // 2 with the rp before 18.0 (tick 30), or 3 with it before 24.0 (tick 40)
    expect(statusesOf("2[18]/3[24]", 1, { foods: [food(1, 29), food(1, 31)] })).toEqual([Array(5).fill("done")]);
    expect(statusesOf("2[18]/3[24]", 1, { tick: 33, foods: [food(1, 32), food(1, 33)] })).toEqual([
      Array(5).fill("pending"),
    ]);
    expect(statusesOf("2[18]/3[24]", 1, { tick: 45 })).toEqual([Array(5).fill("missed")]);
  });

  it("fits no food while the healer has none, and misses a food at the wrong time", () => {
    expect(statusesOf("1(18)/0", 1)).toEqual([Array(4).fill("none")]);
    expect(statusesOf("1(18)/0", 1, { foods: [food(1, 30)] })).toEqual([Array(4).fill("done")]);
    expect(statusesOf("1(18)/0", 1, { foods: [food(1, 25)] })).toEqual([Array(4).fill("missed")]);
  });

  it("takes the same alternative in later calls", () => {
    // "1" of "1/0" in the first call, so "0" of "0/1" in the second, which a food there misses
    const fedFirst = { call: 1, foods: [food(1, 10), food(1, 60, 1)] };
    expect(statusesOf("1/0\n0/1", 1, fedFirst)).toEqual([Array(3).fill("done"), Array(3).fill("missed")]);
    // no food in the first call takes "0", so the second call owes "1"
    expect(statusesOf("1/0\n0/1", 1, { call: 1, tick: 60 })).toEqual([Array(3).fill("none"), Array(3).fill("pending")]);
  });

  it("leaves a continued line's foods to it after a 0", () => {
    // "0" taken in the second call, then 2 on the continued line, which the 0 doesn't count against
    const foods = [food(1, 10), food(1, 70, 1), food(1, 71, 1)];
    expect(statusesOf("1/0\n0/1\n+2", 1, { call: 1, foods })).toEqual([
      Array(3).fill("done"),
      Array(3).fill("none"),
      ["done"],
    ]);
  });

  it("starts a continued line after the alternative taken above", () => {
    // "1" of "0/1" in the second call, so the continued line's rp is the food after it, not before 66.0 (tick 110)
    const foods = [food(1, 55, 1), food(1, 112, 1)];
    expect(statusesOf("1/0\n0/1\n+2[66]", 1, { call: 1, tick: 112, foods })[2]).toEqual(["pending", "missed"]);
  });
});

describe("codeStatuses with an end", () => {
  it("shows a last call healer whose poison kills it by the end as done", () => {
    // poison kills the 6s at 36.0 (tick 60), short of its 2 foods
    const short = { call: 1, foods: [food(1, 40, 1)], poisonDeaths: [60, null] };
    expect(statusesOf("1\n2(30)", 1, short, { end: 36 })[1]).toEqual(["done", "done"]);
    expect(statusesOf("1\n2(30)", 1, short, { end: 35.4 })[1]).toEqual(["pending", "pending"]);
  });

  it("leaves earlier calls to the code", () => {
    expect(statusesOf("2\n1", 1, { poisonDeaths: [30, null] }, { end: 36 })[0]).toEqual(["pending"]);
  });
});

describe("codeStatuses with late poison", () => {
  it("shows a healer poisoned late as missed on the first call, unless the code poisons it late", () => {
    const late = { foods: [food(1, 10), food(1, 12)], poisonedLate: [true, false] };
    expect(statusesOf("2", 1, late)).toEqual([["missed"]]);
    expect(statusesOf("2", 1, late, { latePoison: [1] })).toEqual([["done"]]);
  });

  it("leaves later calls and healers the code doesn't feed", () => {
    const late = { call: 1, foods: [food(1, 60, 1)], poisonedLate: [true, false] };
    expect(statusesOf("0\n1", 1, late)).toEqual([["none"], ["done"]]);
  });
});

describe("tickAtOrAfter", () => {
  it("rounds a time between ticks up", () => {
    expect(tickAtOrAfter(14)).toBe(24);
    expect(tickAtOrAfter(15)).toBe(25);
    expect(tickAtOrAfter(18)).toBe(30);
  });
});
