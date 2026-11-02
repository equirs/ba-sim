import { beforeAll, describe, expect, it } from "vitest";
import type { LineWait } from "../line-trace";
import { scriptOf, type DefenderScriptInfo, type ScriptInfo } from "../script-info";
import { ScriptedGame } from "../scripted-game";
import { loadNativeScript } from "./native-script";
import { loadSandbox, type Sandbox } from "./sandbox";

const SOURCE = `import { defenderScript, hideFromHealerSpawn } from "ba-sim";

function* twice(d) {
  yield* d.wait(1); // twice 1
  yield* d.wait(1); // twice 2
}

export default defenderScript({ id: "t", name: "T", role: "defender", waves: [10], params: {}, create() {
  return function* (d) {
    yield* d.wait(1); // first
    yield* twice(d); // call
    yield* hideFromHealerSpawn(d, 3.0); // helper
  };
} });`;

const OPTIONS = { wave: 10, seed: 1, hammerEquipped: true, defenderLevel: 5, runnerMovements: [] };

// returns the line with the comment, from 1
function line(comment: string): number {
  return SOURCE.split("\n").findIndex((text) => text.endsWith(`// ${comment}`)) + 1;
}

function traceOf(info: ScriptInfo) {
  const game = new ScriptedGame(OPTIONS, [{ seat: "defender", script: scriptOf(info as DefenderScriptInfo) }]);
  game.finish();
  return game.traces[0]!.trace;
}

// each wait's tick and lines, and whether it waits on a new step, since the loaders number steps differently
function shape(waits: readonly LineWait[]) {
  return waits.map(({ tick, lines, step }, i) => ({ tick, lines, newStep: i === 0 || step !== waits[i - 1]!.step }));
}

let sandbox: Sandbox;
beforeAll(async () => {
  sandbox = await loadSandbox();
});

describe("line traces", () => {
  it.each([
    ["natively", (source: string) => loadNativeScript(source)],
    ["in the sandbox", (source: string) => sandbox.script(source)],
  ])("record the script's own lines at each wait, %s", (_, load) => {
    const trace = traceOf(load(SOURCE));
    // once per step, and the helper's own lines aren't the script's
    expect(shape(trace.waits)).toEqual([
      { tick: 0, lines: [line("first")], newStep: true },
      { tick: 1, lines: [line("call"), line("twice 1")], newStep: true },
      { tick: 2, lines: [line("call"), line("twice 2")], newStep: true },
      { tick: 3, lines: [line("helper")], newStep: true },
    ]);
    expect(trace.end).toEqual({ tick: 5, how: "finished" });
  });
});
