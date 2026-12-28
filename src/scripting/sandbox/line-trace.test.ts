import { beforeAll, describe, expect, it } from "vitest";
import type { LineWait } from "../run/line-trace";
import { MODULE_FILES } from "../module-files";
import { scriptOf, type DefenderScriptInfo, type ScriptInfo } from "../script-info";
import { ScriptedGame } from "../run/scripted-game";
import { builtInSource } from "../../strategies/sources";
import { loadBuiltInScript, loadNativeScript } from "./native-script";
import { loadSandbox, type Sandbox } from "./sandbox";

const SOURCE = `import { defenderScript } from "ba-sim";
import { checkHiddenAtSpawn } from "ba-sim/utils/penance";

function* twice(d) {
  yield* d.wait(1); // twice 1
  yield* d.wait(1); // twice 2
}

export default defenderScript({ id: "t", name: "T", role: "defender", waves: [10], *run(d) {
  yield* d.wait(1); // first
  yield* twice(d); // call
  yield* checkHiddenAtSpawn(d, 3.0); // helper
} });`;

const OPTIONS = { wave: 10, seed: 1, hammerEquipped: true, defenderLevel: 5, runnerMovements: [] };

// returns the script's frame on the line with the comment
function line(comment: string) {
  return { file: null, line: SOURCE.split("\n").findIndex((text) => text.endsWith(`// ${comment}`)) + 1 };
}

// returns the frame on the first line of the "ba-sim" file that holds the text
function helperLine(file: string, text: string) {
  return { file, line: MODULE_FILES[file]!.split("\n").findIndex((source) => source.includes(text)) + 1 };
}

function traceOf(info: ScriptInfo) {
  const game = new ScriptedGame(OPTIONS, [{ seat: "defender", script: scriptOf(info as DefenderScriptInfo) }]);
  game.finish();
  return game.traces[0]!.trace;
}

// each wait's tick and lines, and whether it waits on a new step, since the loaders number steps differently
function shape(waits: readonly LineWait[]) {
  return waits.map(({ tick, frames, step }, i) => ({ tick, frames, newStep: i === 0 || step !== waits[i - 1]!.step }));
}

let sandbox: Sandbox;
beforeAll(async () => {
  sandbox = await loadSandbox();
});

describe("line traces", () => {
  it.each([
    ["natively", (source: string) => loadNativeScript(source)],
    ["in the sandbox", (source: string) => sandbox.script(source)],
  ])("record the script's and the helpers' frames at each wait, %s", (_, load) => {
    const trace = traceOf(load(SOURCE));
    // once per step
    expect(shape(trace.waits)).toEqual([
      { tick: 0, frames: [line("first")], newStep: true },
      { tick: 1, frames: [line("call"), line("twice 1")], newStep: true },
      { tick: 2, frames: [line("call"), line("twice 2")], newStep: true },
      {
        tick: 3,
        frames: [line("helper"), helperLine("utils/penance/spawn-timing.ts", "waitUntilTime")],
        newStep: true,
      },
    ]);
    expect(trace.end).toEqual({ tick: 5, how: "finished" });
  });

  it.each([
    ["natively", (id: string) => loadBuiltInScript(id)],
    ["in the sandbox", async (id: string) => sandbox.script(await builtInSource(id))],
  ])("trace a built-in through helpers that call helpers, %s", async (_, load) => {
    const source = await builtInSource("w10-x-69s-def");
    const call = { file: null, line: source.split("\n").findIndex((text) => text.includes("setUpAutoMulti(d,")) + 1 };
    const trace = traceOf(await load("w10-x-69s-def"));
    expect(trace.waits.map((wait) => wait.frames)).toContainEqual([
      call,
      helperLine("utils/defender/tordont.ts", "checkHiddenAtSpawn(d, 12.0)"),
      helperLine("utils/penance/spawn-timing.ts", "waitUntilTime"),
    ]);
  });
});
