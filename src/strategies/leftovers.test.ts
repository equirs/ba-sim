import { describe, expect, it } from "vitest";
import { presetWave } from "../sim/scripting/preset";
import { play } from "../sim/scripting/sweep";
import { waveSeconds } from "../sim/wave/schedule";
import { preset } from "./catalog";

interface Said {
  readonly text: string;
  readonly at: number;
}

// plays a preset's wave, with what the team typed in chat
function playWave(name: string, wave: number, seed: number) {
  const said: Said[] = [];
  const result = play(
    { ...presetWave(preset(name, wave)), depth: 1, attackersPotted: true, maxTicks: 400, seed },
    [],
    (game) => {
      const now = game.messages.filter(({ tick, from }) => tick === game.ticks && from !== undefined);
      said.push(...now.map(({ text }) => ({ text: text.toLowerCase(), at: waveSeconds(game.ticks) })));
    },
  );
  return { ...result, said };
}

describe("leftover penance after the main's cape", () => {
  it("gets reds called and loaded by the collector for a leftover healer", () => {
    const { said, waveEndTick } = playWave("X", 8, 674);
    const reds = said.filter(({ text, at }) => /^\dr$/.test(text) && at > 67.8);
    expect(reds.length).toBeGreaterThan(0);
    // 94.2 without the eggs
    expect(waveSeconds(waveEndTick!)).toBeLessThan(92);
  });

  it("lets a late runner spawn after the cape once the defender calls it", () => {
    const { said, spawnTicks, waveEndTick } = playWave("X", 8, 1935);
    expect(said.find(({ text }) => text === "late runner")!.at).toBeLessThan(54.0);
    // 81.0 and 105.0 with the main holding its spawn back
    expect(waveSeconds(spawnTicks.at(-1)!)).toBeLessThan(72);
    expect(waveSeconds(waveEndTick!)).toBeLessThan(90);
  });

  it("doesn't make the collector reload for penance that die soon", () => {
    const seeds = [5, 6, 29];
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
