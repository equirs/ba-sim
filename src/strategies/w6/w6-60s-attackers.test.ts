import { describe, expect, it } from "vitest";
import { presetWave } from "../../scripting/preset";
import { playFixed } from "../../scripting/run/play-fixed";
import type { ScriptedGame } from "../../scripting/run/scripted-game";
import type { SweepResult } from "../../scripting/run/sweep";
import { npcCanSee } from "../../sim/map/line-of-sight";
import { waveTick } from "../../sim/wave/schedule";
import { preset } from "../catalog";

const TEAM = presetWave(preset("60s"), { params: { healer: { twoX: true } } });
const stalls = (result: SweepResult) =>
  result.notes.filter((note) => note.label.startsWith("extended")).map((note) => note.label);

describe("60s wave 6 attackers and collector", () => {
  it("stay out of the healer spawn's sight, the main until 42.0", () => {
    const seen: string[] = [];
    playFixed(TEAM, { until: 60.0 }, (game, scripted) => {
      const hidden = ["collector", ...(game.ticks <= waveTick(42.0) ? ["main attacker" as const] : [])] as const;
      for (const seat of hidden) {
        const { position } = scripted.playerOf(seat)!;
        if (npcCanSee(game.map, game.layout.healerSpawn, position)) {
          seen.push(`${seat} at ${position.x},${position.y} on tick ${game.ticks}`);
        }
      }
    });
    expect(seen).toEqual([]);
  });

  it("have the 2a wait at (36,31) for a 42s ranger that lived, without shooting it as the 48s spawns", () => {
    const quiet = (tick: number) => tick >= waveTick(47.4) && tick <= waveTick(48.6);
    const spots = new Set<string>();
    let played: ScriptedGame | null = null;
    let rangerAlive = false;
    const fixed = { rangers: { 7: "(34,10)" }, misses: "r7 r7 r7", until: 54.0 };
    playFixed(TEAM, fixed, (game, scripted) => {
      played = scripted;
      if (quiet(game.ticks)) {
        const { x, y } = scripted.playerOf("2nd attacker")!.position;
        spots.add(`${x},${y}`);
        rangerAlive = game.combat.ranger.list.some(({ id, dying }) => id === 7 && !dying);
      }
    });
    const shots = [...played!.commandsOf("2nd attacker")].filter(
      ([tick, commands]) => quiet(tick) && commands.some((c) => c.type === "interact" && c.target.kind === "attack"),
    );
    expect(rangerAlive).toBe(true);
    expect([...spots]).toEqual(["36,31"]);
    expect(shots).toEqual([]);
  });

  // standing still ends the wave at 64.8
  it("have the main pin a 48s that bounces off the healer player", () => {
    const spots = new Set<string>();
    const result = playFixed(TEAM, { healers: { 6: "h (23,64)" } }, (game, scripted) => {
      const { x, y } = scripted.playerOf("main attacker")!.position;
      if (game.ticks >= waveTick(51.0)) {
        spots.add(`${x},${y}`);
      }
    });
    expect(result.notes.map(({ label }) => label)).toContain("hemmed in the 48s");
    expect(spots.size).toBeGreaterThan(1);
    expect(result.waveEndTick).toBe(waveTick(60.6));
  });
});

describe("60s wave 6 wave end", () => {
  // 66.0 without a stall
  it("is held by one stall when the wave would miss 60.0", () => {
    const result = playFixed(TEAM, { healers: { 6: "h (2,87)" } });
    expect(stalls(result)).toHaveLength(1);
    expect(result.healersDeadTick).toBe(waveTick(60.6));
    expect(result.waveEndTick).toBe(waveTick(60.6));
  });

  // the 1x code, where a runner left by the multikill dies at 63.6. 66.0 without the stall
  it("is held over the call change for a shot runner that dies after 60.0", () => {
    const fixed = { runners: "ee s se", healers: { 2: "h 16.2(38,91)", 3: "d 3 h", 4: "h 4 d 4 h 5" } };
    const result = playFixed(preset("60s"), fixed);
    expect(result.notes.map(({ label }) => label)).toContain("called shoot runner for the empty trap");
    expect(result.healersDeadTick).toBe(waveTick(60.0));
    expect(result.waveEndTick).toBe(waveTick(63.6));
  });

  it("isn't held when the wave ends by 60.0", () => {
    const result = playFixed(TEAM);
    expect(stalls(result)).toEqual([]);
    expect(result.waveEndTick).toBe(waveTick(60.0));
  });
});
