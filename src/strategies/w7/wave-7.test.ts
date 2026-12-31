import { describe, expect, it } from "vitest";
import { playFixed, type FixedWave } from "../../scripting/run/play-fixed";
import type { Game } from "../../sim/game";
import { waveTick } from "../../sim/wave/schedule";
import { preset } from "../catalog";

const X = preset("X", 7);

describe("W7 Reg", () => {
  it("has the defender feed runners that the multi missed", () => {
    const { notes, allDeadTick } = playFixed(preset("Reg", 7), { runners: "w e ee s ee", until: 120.0 });
    expect(notes.map(({ label }) => label)).toContain("fed leftover runners");
    // a runner is still alive at 120.0 without the food
    expect(allDeadTick).toBeLessThan(waveTick(96.0));
  });
});

describe("W7 X", () => {
  it("has the 2a chase down a 36s fighter that went east", () => {
    const { kill, waveEndTick } = playFighter(6, { fighters: { 6: "(60,40)" }, misses: "f6 f6" });
    expect(kill).toMatchObject({ by: "2nd attacker", x: 36 });
    expect(waveEndTick).toBe(waveTick(66.0));
  });

  it("has the main dark bow a 42s fighter that followed the healer", () => {
    const { kill, waveEndTick } = playFighter(7, { fighters: { 7: "h" }, misses: "f7" });
    expect(kill).toMatchObject({ by: "main attacker", x: 40 });
    expect(waveEndTick).toBe(waveTick(66.0));
  });

  it("has the healer leave the 54s for a 48s that wandered off, and skip the 42s", () => {
    const { notes, fedOn } = playFed({ healers: { 6: "h (-16,90)" }, until: 72.0 });
    const leftOn = notes.find(({ label }) => label === "left the 54s for healer 6")?.tick;
    expect(leftOn).toBe(waveTick(59.4));
    expect(fedOn(5).filter((tick) => tick > leftOn!)).toEqual([]);
    expect(fedOn(6).filter((tick) => tick > leftOn!).length).toBe(4);
  });

  it("has the healer feed the reserves on time before a 24s that follows an attacker out west", () => {
    const { notes, fedOn } = playFed({ healers: { 4: "h 27.6(33,61) 4 m" } });
    expect(fedOn(5)[0]).toBeLessThanOrEqual(waveTick(46.2));
    expect(fedOn(6)[0]).toBeLessThanOrEqual(waveTick(50.4));
    const wentOn = notes.find(({ label }) => label === "went west for the 24s")!.tick;
    expect(fedOn(4).at(-1)).toBeGreaterThan(wentOn);
  });

  it("shoots a last runner that wanders instead of finding the trap food", () => {
    const { allDeadTick } = playFixed(X, { runners: "w s w w w w", until: 120.0 });
    expect(allDeadTick).toBeLessThanOrEqual(waveTick(72.0));
  });
});

// plays the wave, and returns its end with who killed the fighter and where
function playFighter(id: number, fixed: FixedWave) {
  let kill: { by: string | undefined; x: number } | null = null;
  const { waveEndTick } = playFixed(X, fixed, (game) => {
    const fighter = game.combat.fighter.list.find((npc) => npc.id === id);
    if (kill === null && fighter?.hitpoints === 0) {
      kill = { by: seatOf(game, fighter.hits.at(-1)!.by), x: fighter.position.x };
    }
  });
  return { kill, waveEndTick };
}

function seatOf(game: Game, by: unknown): string | undefined {
  return game.participants.find(({ player }) => player === by)?.seat;
}

// plays the wave, and returns its notes and the ticks each healer ate on
function playFed(fixed: FixedWave) {
  const eaten = new Map<number, number[]>();
  const { notes } = playFixed(X, fixed, (game) => {
    for (const { id, foodsEaten } of game.healers.list) {
      const ticks = eaten.get(id) ?? [];
      eaten.set(id, foodsEaten > ticks.length ? [...ticks, game.ticks] : ticks);
    }
  });
  return { notes, fedOn: (id: number) => eaten.get(id) ?? [] };
}
