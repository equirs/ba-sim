import { describe, expect, it } from "vitest";
import { TWO_EAST_OF_TRAP } from "../../ba-sim/tiles";
import { typedTime } from "../../ba-sim/utils/wave-end/wave-end";
import { presetWave } from "../../scripting/preset";
import { playFixed, type FixedWave } from "../../scripting/run/play-fixed";
import { arenaLayout } from "../../sim/arena-layout";
import { npcCanSee } from "../../sim/map/line-of-sight";
import { chebyshev, sameTile, type Tile } from "../../sim/tile";
import { waveSeconds, waveTick } from "../../sim/wave/schedule";
import { preset } from "../catalog";

const FORTY_EIGHT = presetWave(preset("Cape"));
const FORTY_FIVE = presetWave(preset("Cape"), { params: { healer: { fortyFive: true } } });
const LAST_RUNNER = 5;
// the main's herblore cape holds the first call until then
const CAPE_END = 39.0;
// the healer spawn sees nothing south of this row
const SEEN_FROM_ROW = 30;

describe("cape wave 5", () => {
  it("keeps the attackers at x 26 or less, out of the healer spawn's sight, during the first call", () => {
    const stray: string[] = [];
    playFixed(FORTY_EIGHT, { runners: "s s s s w", until: CAPE_END - 0.6 }, (game, scripted) => {
      // the 2a steps out to block the last runner
      const steppingOut = game.runners.byId(LAST_RUNNER) !== undefined;
      for (const seat of ["main attacker", ...(steppingOut ? [] : ["2nd attacker" as const])] as const) {
        const { position } = scripted.playerOf(seat)!;
        const uphill = position.y >= SEEN_FROM_ROW && position.x > 26;
        if (uphill || npcCanSee(game.map, game.layout.healerSpawn, position)) {
          stray.push(`${seat} at ${position.x},${position.y} on tick ${game.ticks}`);
        }
      }
    });
    expect(stray).toEqual([]);
  });

  it.each([
    { name: "at 19.8 for a swap", healers: { 2: "h" }, moveUp: 19.8 },
    { name: "at 23.4 without one", healers: {}, moveUp: 23.4 },
  ])("has the collector wait east of the trap, then move up to (46,41) $name", ({ healers, moveUp }) => {
    const tiles: Tile[] = [];
    playFixed(FORTY_FIVE, { healers, until: 30.0 }, (_, scripted) => {
      tiles.push(scripted.playerOf("collector")!.position);
    });
    const arrival = tiles.findIndex((at) => sameTile(at, TWO_EAST_OF_TRAP));
    const left = tiles.findIndex((at, tick) => tick > arrival && !sameTile(at, TWO_EAST_OF_TRAP));
    expect(chebyshev(tiles[0]!, arenaLayout(5).startSlots[3]!)).toBeLessThanOrEqual(2);
    expect(arrival).toBeGreaterThan(0);
    // tiles[i] is where the collector stands after tick i + 1, and the move's click walks on the next tick
    expect(left).toBe(waveTick(moveUp));
    expect(tiles.at(-1)).toEqual({ x: 46, y: 41 });
  });

  it("keeps the defender out of sight of the healer spawning at 12.0", () => {
    let seen: boolean | undefined;
    playFixed(FORTY_EIGHT, { until: 12.0 }, (game) => {
      seen = npcCanSee(game.map, game.layout.healerSpawn, game.defender.position);
    });
    expect(seen).toBe(false);
  });
});

/** Plays the wave and returns its result with what each player typed, e.g. "37.2 45". */
function playTyped(team: typeof FORTY_FIVE, fixed: FixedWave = {}) {
  const typedBy: Record<string, string[]> = {};
  const result = playFixed(team, fixed, (game) => {
    for (const { tick, from, channel, text } of game.messages) {
      const seat = game.participants.find(({ player }) => player === from)?.seat;
      if (tick === game.ticks && channel !== undefined && seat !== undefined) {
        (typedBy[seat] ??= []).push(`${waveSeconds(tick).toFixed(1)} ${text}`);
      }
    }
  });
  const ends = (typedBy.healer ?? []).filter((line) => /^\S+ \d+(\.\d)?$/.test(line));
  return { result, healerEnds: ends, second: typedBy["2nd attacker"] ?? [] };
}

describe("the cape's healer", () => {
  it("ends the wave at 45.0 with the 45 code, and calls the end once its food is used up", () => {
    const { result, healerEnds } = playTyped(FORTY_FIVE);
    expect(healerEnds).toEqual(["37.2 45"]);
    expect(result.waveEndTick).toBe(waveTick(45.0));
  });

  it("swaps the 6s's and 12s's foods when the 12s is on it, and kills every healer by 45.0", () => {
    const result = playFixed(FORTY_FIVE, { healers: { 2: "h" } });
    expect(result.notes.map(({ label }) => label)).toContain("the 12s is on the healer, so the 6s gets its foods");
    expect(result.healersDeadTick).toBe(waveTick(45.0));
  });

  it("skips its end call when the 2a called 46.2 and the healers die by then", () => {
    expect(playTyped(FORTY_FIVE, { runners: "s s s s w" }).healerEnds).toEqual([]);
  });

  // healers that roam off, by the end they lead to
  it.each<[number, FixedWave]>([
    [48.0, { runners: "s w", healers: { 2: "h 16.8(-4,39) (48,55)", 4: "h 3 c" } }],
    [51.0, { healers: { 3: "h (88,59)", 5: "h 4" } }],
    [51.0, { healers: { 4: "h (6,43)" } }],
    [54.0, { healers: { 5: "h (-18,52)" } }],
  ])("types the healers' real end time when it's %d", (end, fixed) => {
    const { result, healerEnds } = playTyped(FORTY_FIVE, fixed);
    expect(result.healersDeadTick).toBe(waveTick(end));
    expect(healerEnds.map((line) => line.split(" ")[1])).toEqual([typedTime(waveTick(end))]);
  });

  // 51.0 without the call
  it("ends the wave at 48.0 with the 48 code, as the main forces the check on its call", () => {
    const { result, healerEnds } = playTyped(FORTY_EIGHT, { runners: "w s s s s" });
    expect(healerEnds).toEqual(["39.6 48"]);
    expect(result.waveEndTick).toBe(waveTick(48.0));
  });
});

describe("the cape's attackers", () => {
  it("study Nuff's certificate at 44.4 for a last east runner, which ends the wave at 46.2", () => {
    const { deathTicks, waveEndTick } = playFixed(FORTY_FIVE, { runners: "s s s s e" });
    expect(deathTicks.at(-1)).toBe(waveTick(46.2));
    expect(waveEndTick).toBe(waveTick(46.2));
  });

  // 51.0 without the call or Nuff's
  it("have the 2a call 46.2 for a last west runner it blocks, which the main ends the wave on with Nuff's", () => {
    const { result, second } = playTyped(FORTY_FIVE, { runners: "s s s s w" });
    expect(second).toContain("36.6 46.2");
    expect(result.waveEndTick).toBe(waveTick(46.2));
  });

  it("have the 2a skip the 46.2 call with the 48 code, which the healer plays without alching", () => {
    const { result, second } = playTyped(FORTY_EIGHT, { runners: "s s s s w" });
    expect(second.filter((line) => line.endsWith("46.2"))).toEqual([]);
    expect(result.waveEndTick).toBe(waveTick(48.0));
  });

  it("wield the called arrows on the run-up, and the main's herblore cape once the 24s ranger dies", () => {
    let mainArrowsOn: number | null = null;
    let secondArrowsOn: number | null = null;
    let capeOn: number | null = null;
    playFixed(FORTY_EIGHT, { until: 30.0 }, (game, scripted) => {
      const main = scripted.playerOf("main attacker")!.equipment;
      const second = scripted.playerOf("2nd attacker")!.equipment;
      mainArrowsOn ??= main.get("ammo") ? game.ticks : null;
      secondArrowsOn ??= second.get("ammo") ? game.ticks : null;
      capeOn ??= main.get("cape")?.kind === "herblore-cape" ? game.ticks : null;
    });
    expect(mainArrowsOn).toBe(waveTick(3.6));
    expect(secondArrowsOn).toBe(waveTick(3.6));
    expect(capeOn).toBe(waveTick(26.4));
  });

  it("have the 2a 1 south-west of the fighter spawn by 30.0", () => {
    let at30: Tile | undefined;
    playFixed(FORTY_EIGHT, { until: 30.0 }, (_, scripted) => {
      at30 = scripted.playerOf("2nd attacker")!.position;
    });
    expect(at30).toEqual({ x: 23, y: 46 });
  });
});
