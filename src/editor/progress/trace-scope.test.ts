import { describe, expect, it } from "vitest";
import type { Frame, LineTrace } from "../../sim/scripting/line-trace";
import { calledScope, SCRIPT_SCOPE, scopedTrace, type TraceScope } from "./trace-scope";

const script = (line: number): Frame => ({ file: null, line });
const loop = (line: number): Frame => ({ file: "tordont.ts", line });
const healers = (line: number): Frame => ({ file: "healers.ts", line });
const eachTick = (line: number): Frame => ({ file: "each-tick.ts", line });

// a script whose line 2 runs its own steps on lines 8 and 9 through the eachTick helper, and line 9 calls healers
const EACH_TICK: LineTrace = {
  waits: [
    [script(2), eachTick(19), script(8)],
    [script(2), eachTick(22), script(9), healers(5)],
  ].map((frames, i) => ({ tick: i, frames, step: i + 1 })),
  end: null,
};

// a script that calls the loop helper on line 10, which calls the healers helper on its line 24, and calls the loop
// again after a wait on line 12; each wait's tick is its index
const TRACE: LineTrace = {
  waits: [
    [script(5)],
    [script(10), loop(20)],
    [script(10), loop(24), healers(5)],
    [script(10), loop(26)],
    [script(12)],
    [script(10), loop(20)],
  ].map((frames, i) => ({ tick: i, frames, step: i + 1 })),
  end: { tick: 8, how: "finished" },
};

const LOOP_CALL: TraceScope = { calls: [script(10)], file: "tordont.ts" };

describe("scopedTrace", () => {
  it("keeps the script's own lines, down to the first helper's", () => {
    expect(scopedTrace(TRACE, SCRIPT_SCOPE, 8)).toEqual({
      waits: [[5], [10], [10], [10], [12], [10]].map((lines, i) => ({ tick: i, lines, step: i + 1 })),
      end: TRACE.end,
    });
  });

  it("keeps the script's lines that a helper runs, e.g. through eachTick", () => {
    expect(scopedTrace(EACH_TICK, SCRIPT_SCOPE, 1).waits.map(({ lines }) => lines)).toEqual([
      [2, 8],
      [2, 9],
    ]);
  });

  it("ends a helper's call at the first wait outside it", () => {
    expect(scopedTrace(TRACE, LOOP_CALL, 3)).toEqual({
      waits: [
        { tick: 1, lines: [20], step: 2 },
        { tick: 2, lines: [24], step: 3 },
        { tick: 3, lines: [26], step: 4 },
      ],
      end: { tick: 4, how: "finished" },
    });
  });

  it("follows a call from a helper into another file", () => {
    const scope = { calls: [script(10), loop(24)], file: "healers.ts" };
    expect(scopedTrace(TRACE, scope, 8)).toEqual({
      waits: [{ tick: 2, lines: [5], step: 3 }],
      end: { tick: 3, how: "finished" },
    });
  });

  it("picks the latest call that started by the tick", () => {
    expect(scopedTrace(TRACE, LOOP_CALL, 5)).toEqual({ waits: [{ tick: 5, lines: [20], step: 6 }], end: TRACE.end });
    expect(scopedTrace(TRACE, LOOP_CALL, 0)).toEqual({ waits: [], end: null });
  });
});

describe("calledScope", () => {
  it("finds a call into a file made on one of the lines", () => {
    expect(calledScope(TRACE, SCRIPT_SCOPE, { start: 9, end: 11 }, "tordont.ts")).toEqual(LOOP_CALL);
    expect(calledScope(TRACE, LOOP_CALL, { start: 24, end: 24 }, "healers.ts")).toEqual({
      calls: [script(10), loop(24)],
      file: "healers.ts",
    });
  });

  it("finds a call made on a line that a helper runs", () => {
    expect(calledScope(EACH_TICK, SCRIPT_SCOPE, { start: 9, end: 9 }, "healers.ts")).toEqual({
      calls: [script(2), eachTick(22), script(9)],
      file: "healers.ts",
    });
  });

  it("returns null for lines without a call into the file that waited", () => {
    expect(calledScope(TRACE, SCRIPT_SCOPE, { start: 12, end: 12 }, "tordont.ts")).toBeNull();
    expect(calledScope(TRACE, SCRIPT_SCOPE, { start: 10, end: 10 }, "healers.ts")).toBeNull();
  });
});
