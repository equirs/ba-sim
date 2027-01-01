import { describe, expect, it } from "vitest";
import { HENKE_MAINSTACK, SAFE_ZONE } from "../../ba-sim/tiles";
import { presetWave } from "../../scripting/preset";
import { playFixed, type FixedWave } from "../../scripting/run/play-fixed";
import type { SweepResult } from "../../scripting/run/sweep";
import { sameTile, type Tile } from "../../sim/tile";
import { waveTick } from "../../sim/wave/schedule";
import { preset } from "../catalog";

const TEAM = presetWave(preset("No X", 8));
const labels = (result: SweepResult) => result.notes.map((note) => note.label);

describe("W8 No X defender", () => {
  it("waits a tick on the trap food, so a ws s second runner reaches the Henke mainstack along with them", () => {
    let runner: Tile | undefined;
    let defender: Tile | undefined;
    playFixed(TEAM, { runners: "ws s", until: 17.4 }, (game) => {
      runner = game.runners.byId(2)?.position;
      defender = game.defender.position;
    });
    expect(runner).toEqual(HENKE_MAINSTACK);
    expect(defender).toEqual(HENKE_MAINSTACK);
  });

  it("leaves the trap in time to bring the 30s and 36s to tiles of their own", () => {
    let tiles: (Tile | undefined)[] = [];
    playFixed(TEAM, { until: 63.6 }, (game) => {
      tiles = [5, 6].map((id) => game.healers.list.find((healer) => healer.id === id)?.position);
    });
    expect(tiles).toEqual([
      { x: 43, y: 33 },
      { x: 42, y: 31 },
    ]);
  });

  it.each([
    {
      name: "steps out for the spray of the 6s and 24s",
      fixed: { runners: "w s s w", healers: { 1: "h 2 h", 6: "h 38.4(50,36) 5 h" } },
      sprayers: [1, 4],
    },
    { name: "stays beside the trap when the 36s would spray them too", fixed: {}, sprayers: [] },
  ])("$name", ({ fixed, sprayers }: { fixed: FixedWave; sprayers: number[] }) => {
    const sprayedBy: number[] = [];
    const result = playFixed(TEAM, { ...fixed, until: 54.6 }, (game) => {
      const sprays = game.healers.playerSprays.filter(({ tick }) => tick === game.ticks && tick >= waveTick(52.2));
      sprayedBy.push(...sprays.filter(({ player }) => player === game.defender).map(({ healer }) => healer));
    });
    expect(sprayedBy).toEqual(sprayers);
    expect(labels(result).includes("lost a healer beside the trap")).toBe(sprayers.length > 0);
  });

  it("feeds runners that the multi missed once the reds run out", () => {
    const { allDeadTick } = playFixed(TEAM, {
      runners: "we s eeee s e",
      healers: {
        1: "h (-11,18) 16.8(-10,57) 18.6(61,-13)",
        2: "h 17.4(17,51)",
        3: "h (52,6) 1 d 4 h 3 h 6",
        4: "h 3 d 4 d 4 d 6",
        6: "h 3 40.8(21,50) d 7 m",
      },
      fighters: { 1: "8.4(12,-6) c" },
      calls: { h: "t m" },
      until: 150.0,
    });
    // 130.8 without the food
    expect(allDeadTick).toBeLessThan(waveTick(114.0));
  });
});

describe("W8 No X 2a", () => {
  it("waits to dark bow a surviving 48s ranger again on the way to the safe zone", () => {
    let diedOn: number | null = null;
    let onSafeZone: number | null = null;
    playFixed(TEAM, { playerHits: "max", misses: "r8x3", until: 63.0 }, (game, scripted) => {
      const ranger = game.combat.ranger.list.find(({ spawnedOn }) => spawnedOn === waveTick(48.0));
      diedOn ??= ranger?.diedOn ?? null;
      onSafeZone ??= sameTile(scripted.playerOf("2nd attacker")!.position, SAFE_ZONE) ? game.ticks : null;
    });
    expect(diedOn).toBe(waveTick(57.6));
    expect(onSafeZone).toBe(waveTick(60.6));
  });

  it("kills a surviving 42s fighter on the way to the safe zone", () => {
    let killedFrom: Tile | undefined;
    playFixed(TEAM, { misses: "f7", until: 60.0 }, (game, scripted) => {
      const fighter = game.combat.fighter.list.find(({ spawnedOn }) => spawnedOn === waveTick(42.0));
      if (fighter?.diedOn === game.ticks) {
        killedFrom = scripted.playerOf("2nd attacker")!.position;
      }
    });
    expect(killedFrom).toEqual({ x: 26, y: 29 });
  });
});

describe("W8 No X healer", () => {
  it("goes straight to a 36s out west in the last call, and saves the other foods for the 60s", () => {
    const fedOn: number[] = [];
    const foods = new Map<number, number>();
    const fixed = {
      runners: "s s s s s e",
      healers: { 1: "h (93,51)", 6: "h (22,24)" },
      calls: { h: "w m" },
      until: 90.0,
    };
    playFixed(TEAM, fixed, (game) => {
      game.healers.list.forEach(({ id, foodsEaten }) => foods.set(id, foodsEaten));
      if ((foods.get(6) ?? 0) > fedOn.length) {
        fedOn.push(game.ticks);
      }
    });
    // 8 foods, or from 65.4 after a trip to the cubby
    expect(fedOn).toEqual([37.8, 64.2, 64.8].map(waveTick));
    expect(foods.get(7)).toBe(9);
  });
});
