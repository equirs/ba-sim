import { describe, expect, it } from "vitest";
import { tile } from "../tile";
import type { DefenderScript } from "./script";
import { recordWave, replaying, ScriptedGame } from "./scripted-game";
import { scriptSource } from "./script-export";

const OPTIONS = { wave: 2, seed: 7, hammerEquipped: true, defenderLevel: 5, runnerMovements: [] };

function exportedLines(script: DefenderScript): string[] {
  const recording = recordWave(OPTIONS, { script });
  const replay = new ScriptedGame(recording.options, [{ seat: "defender", controller: replaying(recording.defender) }]);
  return scriptSource(replay, "defender", recording.defender).split("\n");
}

describe("scriptSource", () => {
  it("sends each tick's clicks at the time they were made, naming food by the call", () => {
    const lines = exportedLines(function* (d) {
      yield* d.waitUntilTime(0.6);
      yield* d.stock();
      yield* d.dropAndWalk(d.badFood, 2, tile(40, 33));
    });
    expect(lines).toEqual(
      expect.arrayContaining([
        "  yield* d.waitUntilTime(0.6);",
        "  yield* d.send(d.clicks.stock());",
        "  yield* d.send(...d.clicks.drop(d.badFood, 2), d.clicks.walk(tile(40, 33)));",
      ]),
    );
  });

  it("leaves out walks that a later click in the same tick replaces", () => {
    const lines = exportedLines(function* (d) {
      yield* d.send(d.clicks.walk(tile(40, 33)), d.clicks.walk(tile(41, 33)), d.clicks.stock());
      yield* d.send(d.clicks.walk(tile(40, 33)), d.clicks.walk(tile(41, 33)));
    });
    expect(lines.filter((line) => line.includes("d.send("))).toEqual([
      "  yield* d.send(d.clicks.stock());",
      "  yield* d.send(d.clicks.walk(tile(41, 33)));",
    ]);
  });

  it("leaves out clicks the player made while stalled", () => {
    const lines = exportedLines(function* (d) {
      yield* d.stall("herblore-cape");
      yield* d.startWalking(tile(40, 33));
    });
    expect(lines.filter((line) => line.includes("d.send("))).toEqual([
      '  yield* d.send(d.clicks.stall("herblore-cape"));',
    ]);
  });
});
