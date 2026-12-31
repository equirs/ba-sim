import { describe, expect, it } from "vitest";
import { presetWave } from "../scripting/preset";
import { play } from "../scripting/run/sweep";
import { waveSeconds } from "../sim/wave/schedule";
import { preset } from "./catalog";

interface Said {
  readonly text: string;
  readonly at: number;
}

// plays a preset's wave, with what the team typed in chat
function playWave(name: string, wave: number, seed: number, movements: readonly string[] = []) {
  const said: Said[] = [];
  const result = play(
    { ...presetWave(preset(name, wave)), depth: 1, attackersPotted: true, maxTicks: 400, seed },
    movements,
    (game) => {
      const now = game.messages.filter(({ tick, from }) => tick === game.ticks && from !== undefined);
      said.push(...now.map(({ text }) => ({ text: text.toLowerCase(), at: waveSeconds(game.ticks) })));
    },
  );
  return { ...result, said };
}

describe("leftover penance after the main's cape", () => {
  it("gets reds called and loaded by the collector for a leftover healer", () => {
    const { said, waveEndTick } = playWave("X", 8, 301);
    const reds = said.filter(({ text, at }) => /^\dr$/.test(text) && at > 68.4);
    expect(reds.length).toBeGreaterThan(0);
    // 79.2 without the shots
    expect(waveSeconds(waveEndTick!)).toBeLessThan(78);
  });

  it("lets a late runner spawn after the cape once the defender calls it", () => {
    const { said, spawnTicks, waveEndTick } = playWave("X", 8, 107, "ss ssw sw sw w w s".split(" "));
    expect(said.find(({ text }) => text === "late runner")!.at).toBeLessThan(54.0);
    // 78.0 without the call
    expect(waveSeconds(spawnTicks.at(-1)!)).toBeLessThan(72);
    expect(waveSeconds(waveEndTick!)).toBeLessThan(90);
  });

  it("doesn't make the collector reload for penance that die soon", () => {
    const seeds = [3, 4, 5];
    seeds.forEach((seed) => {
      const { redsHeld, waveEndTick } = redsAfterTheCape(seed);
      expect(waveEndTick).not.toBeNull();
      expect(new Set(redsHeld)).toEqual(new Set([1]));
    });
  });
});

// the reds the W7 Reg collector still carries on each tick from the cape's last ticks to the wave's end
function redsAfterTheCape(seed: number) {
  const redsHeld: number[] = [];
  const options = { ...presetWave(preset("Reg", 7)), depth: 1, attackersPotted: true, maxTicks: 280, seed };
  const { waveEndTick } = play(options, [], (game) => {
    if (waveSeconds(game.ticks) > 74 && game.healers.list.length > 0) {
      const { player } = game.participants.find(({ role }) => role === "collector")!;
      redsHeld.push(player.inventory.slots.filter((item) => item === "red-egg").length);
    }
  });
  return { redsHeld, waveEndTick };
}
