import { describe, expect, it } from "vitest";
import { playFixed, type FixedWave } from "../scripting/run/play-fixed";
import { waveTick } from "../sim/wave/schedule";
import { preset } from "./catalog";

// plays a W8 X wave, with the tick of each message the team typed in chat
function playX(fixed: FixedWave) {
  const said: { readonly text: string; readonly tick: number }[] = [];
  const result = playFixed(preset("X", 8), fixed, (game) => {
    const now = game.messages.filter(({ tick, from }) => tick === game.ticks && from !== undefined);
    said.push(...now.map(({ text, tick }) => ({ text: text.toLowerCase(), tick })));
  });
  return { ...result, said };
}

describe("leftover penance after the main's cape", () => {
  it("gets reds called and loaded by the collector for a leftover healer", () => {
    const { said, waveEndTick } = playX({ healers: { 2: "h (-13,86)", 4: "h 4" } });
    expect(said).toContainEqual({ text: "1r", tick: waveTick(69.0) });
    // 78.0 without the reds
    expect(waveEndTick).toBe(waveTick(75.0));
  });

  it("lets a late runner spawn after the cape once the defender calls it", () => {
    const fixed = { runners: "s ssw sw", healers: { 2: "h 18.6(28,12)" } };
    const { said, spawnTicks, waveEndTick } = playX(fixed);
    expect(said).toContainEqual({ text: "late runner", tick: waveTick(52.2) });
    // 75.0 and 93.0 without the call
    expect(spawnTicks.at(-1)).toBe(waveTick(68.4));
    expect(waveEndTick).toBe(waveTick(86.4));
  });

  it("doesn't make the collector reload for penance that die soon", () => {
    const redsHeld: number[] = [];
    const { waveEndTick } = playFixed(
      preset("Reg", 7),
      { healers: { 5: "h" }, calls: { h: "t" } },
      (game, scripted) => {
        if (game.ticks > waveTick(74.0) && game.healers.list.length > 0) {
          redsHeld.push(scripted.playerOf("collector")!.inventory.count("red-egg"));
        }
      },
    );
    // a reload would load the last red on 75.6
    expect(redsHeld).toEqual([1, 1, 1, 1, 1, 1]);
    expect(waveEndTick).toBe(waveTick(77.4));
  });
});
