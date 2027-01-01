import { describe, expect, it } from "vitest";
import type { GameOptions } from "../../sim/game-options";
import { tile } from "../../sim/tile";
import type { DefenderScript, HealerScript } from "../script";
import { recordedCommands, recordWave, replaying, ScriptedGame, type Recording } from "./scripted-game";
import { scriptSource } from "./script-export";
import { loadNativeScript } from "../sandbox/native-script";
import { scriptOf, type DefenderScriptInfo } from "../script-info";

const OPTIONS = { wave: 2, seed: 7, hammerEquipped: true, defenderLevel: 5, runnerMovements: [] };

// a healer who calls the defender's food, which the defender hears and the export names food by
const callingHealer: HealerScript = function* (h) {
  h.keepCalling({ firstCall: "asap" });
  yield* h.wait();
};

function exported(script: DefenderScript, options: GameOptions = OPTIONS): { recorded: Recording; source: string } {
  const recorded = recordWave(options, { scripts: { defender: script, healer: callingHealer } });
  const commands = recordedCommands(recorded, "defender");
  const replay = new ScriptedGame(recorded.options, [
    { seat: "defender", controller: replaying(commands) },
    { seat: "healer", script: callingHealer },
  ]);
  return { recorded, source: scriptSource(replay, "defender", commands) };
}

function exportedLines(script: DefenderScript): string[] {
  return exported(script).source.split("\n");
}

describe("scriptSource", () => {
  it("sends each tick's clicks at the time they were made, naming food by the call", () => {
    const lines = exportedLines(function* (d) {
      yield* d.waitUntilTime(0.6);
      yield* d.stock();
      yield* d.dropAndWalk(2, tile(40, 33), d.badFood);
    });
    expect(lines).toEqual(
      expect.arrayContaining([
        "    yield* d.waitUntilTime(0.6);",
        "    yield* d.send(d.clicks.stock());",
        "    yield* d.send(...d.clicks.drop(2, d.badFood), d.clicks.walk(tile(40, 33)));",
      ]),
    );
  });

  it("leaves out walks that a later click in the same tick replaces", () => {
    const lines = exportedLines(function* (d) {
      yield* d.send(d.clicks.walk(tile(40, 33)), d.clicks.walk(tile(41, 33)), d.clicks.stock());
      yield* d.send(d.clicks.walk(tile(40, 33)), d.clicks.walk(tile(41, 33)));
    });
    expect(lines.filter((line) => line.includes("d.send("))).toEqual([
      "    yield* d.send(d.clicks.stock());",
      "    yield* d.send(d.clicks.walk(tile(41, 33)));",
    ]);
  });

  it("leaves out clicks the player made while stalled", () => {
    const lines = exportedLines(function* (d) {
      yield* d.stall("uri-emote");
      yield* d.startWalking(tile(40, 33));
    });
    expect(lines.filter((line) => line.includes("d.send("))).toEqual([
      '    yield* d.send(d.clicks.emote("uri-transform"));',
    ]);
  });

  it("names the items of a use", () => {
    const lines = exported(
      function* (d) {
        yield* d.send(...d.clicks.use("tinderbox", "jogre-bones"));
      },
      { ...OPTIONS, bonesKit: true },
    ).source.split("\n");
    expect(lines).toEqual(expect.arrayContaining(['    yield* d.send(...d.clicks.use("tinderbox", "jogre-bones"));']));
    expect(lines).toContain("  bonesKit: true,");
  });

  it("names the item of an alch, and of no option that only one item has", () => {
    const script: HealerScript = function* (h) {
      yield* h.send(...h.clicks.alch("healer-horn", "high"));
      yield* h.stock();
    };
    const recorded = recordWave(OPTIONS, { scripts: { healer: script } });
    const commands = recordedCommands(recorded, "healer");
    const replay = new ScriptedGame(recorded.options, [{ seat: "healer", controller: replaying(commands) }]);
    const source = scriptSource(replay, "healer", commands);
    expect(source).toContain('yield* d.send(...d.clicks.alch("healer-horn", "high"));');
    expect(source).toContain("yield* d.send(d.clicks.stock());");
  });

  it("exports a script the Scripts view can add, which clicks the same", () => {
    const { recorded, source } = exported(function* (d) {
      yield* d.waitUntilTime(0.6);
      yield* d.stock();
      yield* d.walkTo(tile(40, 33));
      yield* d.drop(2);
    });
    const info = loadNativeScript(source) as DefenderScriptInfo;
    expect(info).toMatchObject({ id: "recorded-w2-7-defender", role: "defender", waves: [2], formats: ["DuoAtt"] });
    const replayed = recordWave(OPTIONS, { scripts: { defender: scriptOf(info), healer: callingHealer } });
    expect(recordedCommands(replayed, "defender")).toEqual(recordedCommands(recorded, "defender"));
  });
});
