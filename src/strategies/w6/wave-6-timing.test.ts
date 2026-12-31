import { describe, expect, it } from "vitest";
import { HEALER_SCENARIOS } from "../../sim/penance/healers/healer-control";
import { waveSeconds, waveTick } from "../../sim/wave/schedule";
import { presetWave } from "../../scripting/preset";
import { play } from "../../scripting/run/sweep";
import type { Tile } from "../../sim/tile";
import { preset } from "../catalog";

// these tests play the 2x code
const TWO_X = { params: { healer: { twoX: true } } };

const options = { ...presetWave(preset("60s"), TWO_X), depth: 1, maxTicks: 220, attackersPotted: true };

describe("57s wave 6 lure", () => {
  const fiftySeven = { ...presetWave(preset("57s")), depth: 1, maxTicks: 220, attackersPotted: true };
  // the seed, movements and calls these tests play
  const recorded = {
    ...fiftySeven,
    seed: 1793988372868,
    forcedCalls: {
      collector: ["blue-egg", "red-egg"],
      defender: ["tofu", "crackers"],
      healer: ["poisoned-tofu", "poisoned-meat"],
    },
  } as const;

  it("lands the player 1 north of the 36s for its first food at 45.0, on any healer scenario", () => {
    for (const healerControl of Object.values(HEALER_SCENARIOS)) {
      let player: Tile | undefined;
      let thirtySix: Tile | undefined;
      let firstFood: number | null = null;
      play({ ...recorded, healerControl }, ["s", "s", "s", "s", "es", "s"], (game) => {
        const healer = game.healers.list.find(({ id }) => id === 5);
        if (game.ticks === waveTick(44.4)) {
          player = game.participants.find(({ role }) => role === "healer")!.player.position;
          thirtySix = healer?.position;
        }
        if (firstFood === null && (healer?.foodsEaten ?? 0) > 0) {
          firstFood = game.ticks;
        }
      });
      expect(thirtySix).toEqual({ x: 37, y: 33 });
      expect(player).toEqual({ x: 37, y: 34 });
      expect(firstFood).toBe(waveTick(45.0));
    }
  });

  it("has the main bring the 42s onto the player, who feeds both from one tile", () => {
    let fortyTwo: Tile | undefined;
    let player: Tile | undefined;
    const result = play(recorded, ["s", "s", "s", "s", "es", "s"], (game) => {
      if (game.ticks === waveTick(48.0)) {
        fortyTwo = game.healers.list.find(({ id }) => id === 6)?.position;
        player = game.participants.find(({ role }) => role === "healer")!.player.position;
      }
    });
    expect(fortyTwo).toEqual({ x: 37, y: 35 });
    expect(player).toEqual({ x: 37, y: 34 });
    // the 36s needn't die by 52.8, as long as the wave ends by 57.0
    expect(Math.max(...result.healerDeathTicks.slice(4).map((tick) => tick ?? Infinity))).toBeLessThanOrEqual(
      waveTick(57.0),
    );
  });

  it("ends at 57.0 with the main's stall and the team's eggs, on any healer scenario", () => {
    for (const healerControl of Object.values(HEALER_SCENARIOS)) {
      const result = play({ ...recorded, healerControl }, ["s", "s", "s", "s", "es", "s"]);
      expect(result.waveEndTick).toBe(waveTick(57.0));
    }
  });

  it("capes only after a late healer is out, and the collector still lures the 36s", () => {
    // seeds with the 42s at 48.0 alone, and with the 36s at 42.0 and the 42s at 48.0
    for (const [seed, thirtySixSpawn] of [
      [25, 36.0],
      [470, 42.0],
    ] as const) {
      let firstStall: number | null = null;
      const spawns = new Map<number, number>();
      let collectorLured = false;
      play({ ...fiftySeven, seed, healerControl: HEALER_SCENARIOS.random }, ["s", "s", "s", "s", "s", "s"], (game) => {
        game.healers.list.forEach(({ id }) => spawns.has(id) || spawns.set(id, game.ticks));
        firstStall ??= game.schedule.isStalled(game.ticks) ? game.ticks : null;
        const target = game.healers.list.find(({ id }) => id === 5)?.target;
        const collector = game.participants.find(({ role }) => role === "collector")!.player;
        collectorLured ||= target?.kind === "player" && target.player === collector;
      });
      expect(spawns.get(5)).toBe(waveTick(thirtySixSpawn));
      expect(spawns.get(6)).toBe(waveTick(48.0));
      expect(firstStall).toBe(waveTick(53.4));
      expect(collectorLured).toBe(true);
    }
  });

  it("feeds the code on the recorded wave, which kills the 6s and 12s in time for the 36s and 42s", () => {
    const result = play(recorded, ["s", "s", "s", "s", "es", "s"]);
    expect(result.failures).toEqual([]);
    expect(result.healerDeathTicks.slice(0, 2)).toEqual([36.0, 42.0].map(waveTick));
  });
});

describe("60s wave 6 timing", () => {
  it("lands the 42s's first food at 46.2 from the block, whenever the player arrives", () => {
    const random = { ...options, healerControl: HEALER_SCENARIOS.random };
    for (const seed of [3, 6]) {
      let firstFood: number | null = null;
      let player: Tile | undefined;
      play({ ...random, seed }, ["s", "s", "s", "s", "s", "s"], (game) => {
        const fortyTwo = game.healers.list.find((healer) => healer.id === 5);
        if (firstFood === null && (fortyTwo?.foodsEaten ?? 0) > 0) {
          firstFood = game.ticks;
          player = game.participants.find(({ role }) => role === "healer")!.player.position;
        }
      });
      expect(firstFood).toBe(waveTick(46.2));
      expect(player).toEqual({ x: 46, y: 39 });
    }
  });

  it("lands the 18s's first food in its window, even when the 6s and 12s still need food", () => {
    const random = { ...options, healerControl: HEALER_SCENARIOS.random };
    // the 18s walks up to the player while they chase the 6s, which used to make its first food late
    for (const seed of [75, 89, 102, 110, 147, 166, 181]) {
      let firstFood: number | null = null;
      play({ ...random, seed }, ["s", "s", "s", "s", "s", "s"], (game) => {
        const eighteen = game.healers.list.find((healer) => healer.id === 3);
        if (firstFood === null && (eighteen?.foodsEaten ?? 0) > 0) {
          firstFood = game.ticks;
        }
      });
      expect(firstFood).not.toBeNull();
      expect(firstFood!).toBeLessThan(waveTick(21.0));
    }
  });

  it("stays on the north food until the 37.8 click, even when the repair ends early", () => {
    for (const movements of [
      ["s", "e", "e", "s", "s", "s"],
      ["s", "s", "s", "s", "s", "s"],
    ]) {
      let at378: Tile | undefined;
      play({ ...options, seed: 1 }, movements, (game) => {
        if (game.ticks === waveTick(37.8)) {
          at378 = game.defender.position;
        }
      });
      expect(at378).toEqual({ x: 45, y: 35 });
    }
  });

  it("lures the 42 from next to the trap when the north repair ends too late for the relure", () => {
    const random = { ...options, healerControl: HEALER_SCENARIOS.random };
    let at: Tile | undefined;
    let chargesAtMulti: number | undefined;
    const result = play({ ...random, seed: 5 }, ["e", "w", "s", "s", "e", "s"], (game) => {
      if (game.ticks === waveTick(48.0)) {
        at = game.healers.list.find((healer) => healer.id === 5)?.position;
      }
      if (game.ticks === waveTick(54.0)) {
        chargesAtMulti = game.traps.east.charges;
      }
    });
    expect(result.notes.map((note) => note.label)).toContain("late relure from next to the trap");
    // a tofu first call puts it a tile south, still in the healer player's reach on the block
    expect(Math.max(Math.abs(at!.x - 47), Math.abs(at!.y - 39))).toBeLessThanOrEqual(1);
    expect(chargesAtMulti).toBe(2);
    expect(result.allDeadTick).not.toBeNull();
  });
});

describe("60s wave 6 healer", () => {
  it("with a tofu first call, feeds the 6s 4 at once and clicks the 12s straight after, in its first 5 ticks", () => {
    let checked = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const landed = new Map<number, number[]>();
      let tofu = false;
      play({ ...options, seed, maxTicks: 30 }, ["s", "s", "s", "s", "s", "s"], (game) => {
        tofu ||= game.ticks === 1 && game.poisonCall === "poisoned-tofu";
        for (const healer of game.healers.list.filter(({ id }) => id <= 2)) {
          const before = landed.get(healer.id) ?? [];
          if (healer.foodsEaten > before.length) {
            landed.set(healer.id, [...before, game.ticks]);
          }
        }
      });
      if (!tofu) {
        continue;
      }
      checked++;
      expect(landed.get(1)).toHaveLength(4);
      expect(waveSeconds(landed.get(1)!.at(-1)!)).toBeLessThan(14.4);
      expect(waveSeconds(landed.get(2)![0]!)).toBeLessThanOrEqual(15.0);
    }
    expect(checked).toBeGreaterThan(0);
  });
});

describe("60s wave 6 2nd attacker", () => {
  it("waits off the cannon platform on (36,31) for a 42s ranger that lived, through the 48s's spawn", () => {
    // seed 14: the 42s ranger lives through both dark bows
    const spots: Tile[] = [];
    let fortyEightTookTheSecond = false;
    play({ ...options, seed: 14 }, [], (game) => {
      const second = game.participants.find(({ name }) => name === "2nd Attacker")!.player;
      if (game.ticks >= waveTick(47.4) && game.ticks <= waveTick(48.6)) {
        spots.push({ ...second.position });
      }
      const target = game.healers.list.find(({ id }) => id === 6)?.target;
      fortyEightTookTheSecond ||= target?.kind === "player" && target.player === second;
    });
    expect(spots.every(({ x, y }) => x === 36 && y === 31)).toBe(true);
    expect(fortyEightTookTheSecond).toBe(false);
  });
});

describe("60s wave 6 main", () => {
  it("stalls over the call change for a shot runner that dies after 60.0", () => {
    // the healers die by 59.4, and the last runners after 60.0
    const result = play({ ...options, seed: 7 }, []);
    expect(result.notes.map(({ label }) => label)).toContain("extended the wave by 3 ticks");
    expect(result.waveEndTick).toBe(waveTick(61.8));
  });

  it("pins a 48s lured onto the healer player that bounces off, instead of standing still", () => {
    // seed 41: the 48s bounces off and roams north-west until it dies at 60.6
    const random = { ...options, healerControl: HEALER_SCENARIOS.random };
    const spots = new Set<string>();
    const result = play({ ...random, seed: 41 }, ["s", "s", "s", "s", "s", "s"], (game) => {
      const main = game.participants.find(({ name }) => name === "Main Attacker")!.player;
      if (game.ticks >= waveTick(51.0)) {
        spots.add(`${main.position.x},${main.position.y}`);
      }
    });
    expect(result.notes.map(({ label }) => label)).toContain("hemmed in the 48s");
    expect(spots.size).toBeGreaterThan(1);
    expect(result.waveEndTick).toBe(waveTick(60.6));
  });
});

describe("60s wave 6 defender", () => {
  it("repairs on the north food when the dying runner despawns as they step onto it", () => {
    // seed 521 with the 1x code: the 12s runner despawns at 31.2
    const result = play(
      { ...presetWave(preset("60s")), depth: 1, attackersPotted: true, maxTicks: 220, seed: 521 },
      [],
    );
    expect(result.notes.map(({ label }) => label)).toContain("repaired on the north food");
    expect(result.failures).toEqual([]);
    expect(result.waveEndTick).not.toBeNull();
  });

  it("feeds runners that outlive the multikill", () => {
    const wave = { ...presetWave(preset("60s")), depth: 1, attackersPotted: true, maxTicks: 250, seed: 74 };
    expect(play(wave, ["w", "w", "e", "w", "w", "w"]).waveEndTick).not.toBeNull();
  });
});
