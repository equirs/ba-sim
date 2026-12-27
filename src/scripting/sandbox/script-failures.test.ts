import { beforeAll, describe, expect, it } from "vitest";
import { scriptOf } from "../script-info";
import { recordWave, ScriptedGame } from "../run/scripted-game";
import { loadNativeScript } from "./native-script";
import { loadSandbox, type Sandbox } from "./sandbox";

const OPTIONS = { wave: 6, seed: 1, hammerEquipped: true, defenderLevel: 5, runnerMovements: [] };

let sandbox: Sandbox;
beforeAll(async () => {
  sandbox = await loadSandbox();
});

const LOADERS = [
  ["natively", (source: string) => loadNativeScript(source)],
  ["in the sandbox", (source: string) => sandbox.script(source)],
] as const;

describe("script failures", () => {
  it.each(LOADERS)("reports the line a script throws on, %s", (_, load) => {
    const source = `import { defenderScript } from "ba-sim";

interface Spot { at: number }

export default defenderScript({ id: "t", name: "T", role: "defender", waves: [1], *run(d) {
  yield* d.wait(2);
  const spot: Spot | undefined = undefined;
  d.note(String((spot as unknown as Spot).at));
} });`;
    const recording = recordWave(OPTIONS, { scripts: { defender: scriptOf(load(source)) } });
    expect(recording.failures).toEqual([
      { seat: "defender", failure: { message: expect.stringMatching(/^TypeError: /), tick: 2, line: 8 } },
    ]);
  });

  it.each(LOADERS)("fails a wait that never ends on its line, %s", (_, load) => {
    const source = `import { defenderScript, tile } from "ba-sim";

export default defenderScript({ id: "t", name: "T", role: "defender", waves: [1], *run(d) {
  yield* d.waitUntilOn(tile(1, 1));
} });`;
    const game = new ScriptedGame(OPTIONS, [{ seat: "defender", script: scriptOf(load(source)) }]);
    for (let i = 0; i < 301; i++) {
      game.tick();
    }
    expect(game.failures).toEqual([
      {
        seat: "defender",
        failure: { message: expect.stringContaining("Waited 300 ticks to stand on (1, 1)"), tick: 300, line: 4 },
      },
    ]);
  });

  it.each(LOADERS)("fails a step called without yield* on its line, %s", (_, load) => {
    const source = `import { defenderScript } from "ba-sim";

export default defenderScript({ id: "t", name: "T", role: "defender", waves: [1], *run(d) {
  yield* d.wait(2);
  d.stall("shrink");
  yield* d.wait();
} });`;
    const recording = recordWave(OPTIONS, { scripts: { defender: scriptOf(load(source)) } });
    expect(recording.failures).toEqual([
      { seat: "defender", failure: { message: "Missing yield* before stall(), so it never ran", tick: 2, line: 5 } },
    ]);
  });
});
