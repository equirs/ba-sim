import { describe, expect, it } from "vitest";
import { npcCanSee } from "../../sim/map/line-of-sight";
import { waveSeconds, waveTick } from "../../sim/wave/schedule";
import { HEALER_SCENARIOS } from "../../sim/penance/healers/healer-control";
import { collectorScript, defenderScript } from "../../sim/scripting/module/core/scripts";
import { presetWave } from "../../sim/scripting/preset";
import { scriptOf } from "../../sim/scripting/script-info";
import { play, sweep, type SweepResult } from "../../sim/scripting/sweep";
import { tile, type Tile } from "../../sim/tile";
import { preset } from "../catalog";
import waveSixFiftySeven from "./w6-57s-def";

// these tests play the 2x code
const TWO_X = { params: { healer: { twoX: true } } };

// waits in a dead end north of where west runners stop, which keeps runners near it rendered
const collector = scriptOf(
  collectorScript({
    id: "collector-waiting",
    name: "Waiting collector",
    role: "collector",
    waves: [6],
    formats: ["DuoAtt"],
    *run(c) {
      c.keepCalling();
      yield* c.walkTo(tile(30, 48));
    },
  }),
);
const results = sweep({ wave: 6, scripts: { collector, defender: scriptOf(waveSixFiftySeven) }, depth: 1 });

function westRunnersAfterFirst(result: SweepResult): number {
  return result.movements.slice(1).filter((movement) => movement === "w").length;
}

describe("57s wave 6", () => {
  it("kills every runner by 55.8 unless four of runners 2 to 6 go west", () => {
    const failed = results.filter((result) => result.allDeadTick === null || waveSeconds(result.allDeadTick) > 55.8);
    expect(failed.length).toBeGreaterThan(0);
    expect(failed.every((result) => westRunnersAfterFirst(result) >= 4)).toBe(true);
    expect(results.filter((result) => westRunnersAfterFirst(result) >= 4)).toHaveLength(failed.length);
  });

  it("stays out of sight of the healers spawning at 12.0, 36.0 and 42.0", () => {
    expect(results.flatMap((result) => result.notes).filter((note) => note.label.startsWith("seen"))).toEqual([]);
  });

  // from 42.0 the defender is 16 tiles from where a west movement ends, so only a teammate renders the runner there
  it("leaves a last west runner alive without a teammate near the runner spawn", () => {
    const alone = play({ wave: 6, scripts: { defender: scriptOf(waveSixFiftySeven) }, depth: 1 }, [
      "s",
      "s",
      "s",
      "s",
      "s",
      "w",
    ]);
    expect(alone.allDeadTick).toBeNull();
    const withCollector = play({ wave: 6, scripts: { collector, defender: scriptOf(waveSixFiftySeven) }, depth: 1 }, [
      "s",
      "s",
      "s",
      "s",
      "s",
      "w",
    ]);
    expect(waveSeconds(withCollector.allDeadTick!)).toBe(55.8);
  });
});

describe("60s wave 6", () => {
  const options = { ...presetWave(preset("60s"), TWO_X), depth: 1, attackersPotted: true };
  const end = (seed: number, movements: string) =>
    waveSeconds(play({ ...options, seed }, movements.split(" ")).allDeadTick!);

  it("kills every runner by 57.0 when they all go south", () => {
    expect(end(1, "s s s s s s")).toBeCloseTo(57.0);
  });

  // seed 4 holds runners 2 and 4 off the north food together
  it("steps off the north food so the runners held off it soft crash", () => {
    expect(end(4, "s s s s s s")).toBeCloseTo(57.0);
  });

  it("kills every runner by 57.0 in the recorded wave the strat came from", () => {
    expect(end(1793422564605, "ss sw e ss w s")).toBeCloseTo(57.0);
  });

  it("recovers a first runner that goes west twice with food west of the hammer", () => {
    const result = play({ ...options, seed: 1793424574768 }, "ww s w s s e".split(" "));
    expect(result.notes.map((note) => note.label)).toContain("recovered a ww first runner");
    expect(waveSeconds(result.allDeadTick!)).toBeCloseTo(57.0);
  });

  it("stays out of sight of the healers spawning at 12.0 and 24.0", () => {
    const notes = sweep({ ...options, maxTicks: waveTick(27.0) }).flatMap((result) => result.notes);
    expect(notes.filter((note) => note.label.startsWith("seen"))).toEqual([]);
  });

  it("ends the wave by 60.0 on the recording's seed and on all south waves", () => {
    const wave = (seed: number, movements: string) =>
      waveSeconds(play({ ...options, depth: 2, seed }, movements.split(" ")).waveEndTick!);
    expect(wave(1793902025263, "es e w e s s")).toBeLessThanOrEqual(60);
    expect(wave(1, "s s s s s s")).toBeLessThanOrEqual(60);
  });

  it("keeps the collector, and the main until 42.0, out of the healer spawn's sight", () => {
    const seen: string[] = [];
    play(options, ["s", "s", "s", "s", "s", "s"], (game) => {
      const hidden = game.participants.filter(
        ({ role }) => role === "collector" || (role === "attacker" && waveSeconds(game.ticks) <= 42),
      );
      for (const { role, player } of hidden) {
        if (npcCanSee(game.map, game.layout.healerSpawn, player.position)) {
          seen.push(`${role} at ${player.position.x},${player.position.y} on tick ${game.ticks}`);
        }
      }
    });
    expect(seen).toEqual([]);
  });

  it("lands the 6s's last food at or after 18.0, and before the 18s's first, unless the first call is tofu", () => {
    for (let seed = 1; seed <= 8; seed++) {
      let thirdOn: number | null = null;
      let eighteenFirstOn: number | null = null;
      let tofu = false;
      play({ ...options, seed }, ["s", "s", "s", "s", "s", "s"], (game) => {
        tofu ||= game.ticks === 1 && game.poisonCall === "poisoned-tofu";
        const eaten = (id: number) => game.healers.list.find((healer) => healer.id === id)?.foodsEaten ?? 0;
        if (thirdOn === null && eaten(1) === 3) {
          thirdOn = game.ticks;
        }
        if (eighteenFirstOn === null && eaten(3) === 1) {
          eighteenFirstOn = game.ticks;
        }
      });
      if (!tofu) {
        expect(waveSeconds(thirdOn!)).toBeGreaterThanOrEqual(18);
        expect(eighteenFirstOn!).toBeGreaterThan(thirdOn!);
      }
    }
  });

  it("feeds the 6s 3 (4 with tofu) and the 12s 5 before the restock, so the 42s and 48s spawn on time", () => {
    // seed 45's 12s healer follows the collector out of the healer player's reach
    const seeds = Array.from({ length: 100 }, (_, i) => i + 1).filter((seed) => seed !== 45);
    for (const seed of seeds) {
      const foods = new Map<number, number>();
      const spawnedOn = new Map<number, number>();
      const healerControl = HEALER_SCENARIOS.random;
      let sixFoods = 3;
      play({ ...options, seed, healerControl }, ["s", "s", "s", "s", "s", "s"], (game) => {
        if (game.ticks === 1 && game.poisonCall === "poisoned-tofu") {
          sixFoods = 4;
        }
        for (const healer of game.healers.list) {
          spawnedOn.set(healer.id, healer.spawnedOn);
          if (waveSeconds(game.ticks) <= 28.2) {
            foods.set(healer.id, healer.foodsEaten);
          }
        }
      });
      expect([seed, foods.get(1), foods.get(2)]).toEqual([seed, sixFoods, 5]);
      expect([seed, waveSeconds(spawnedOn.get(5)!)]).toEqual([seed, 42]);
      expect([seed, waveSeconds(spawnedOn.get(6)!)]).toEqual([seed, 48]);
    }
  });

  it("waits at (45,41) for healers spawning at 48.0 and 54.0, and steps north unless the first is chasing the player", () => {
    let steppedNorth = false;
    for (let seed = 1; seed <= 8; seed++) {
      const spawnedOn = new Map<number, number>();
      let waitedAt: Tile | undefined;
      const result = play({ ...options, seed }, ["s", "s", "s", "s", "s", "s"], (game) => {
        const { player } = game.participants.find(({ role }) => role === "healer")!;
        game.healers.list.forEach((healer) => spawnedOn.set(healer.id, healer.spawnedOn));
        if (game.ticks === waveTick(38.4)) {
          // leaves the 12s alive at 42.0, which pushes the last two spawns back
          game.healers.list.find((healer) => healer.id === 2)!.hitpoints += 8;
        }
        if (game.ticks === waveTick(48.0)) {
          waitedAt = player.position;
        }
        if (game.ticks === waveTick(54.0) && player.position.x === 45 && player.position.y === 42) {
          steppedNorth = true;
        }
      });
      expect(waveSeconds(spawnedOn.get(5)!)).toBe(48);
      expect(waveSeconds(spawnedOn.get(6)!)).toBe(54);
      expect(waitedAt).toEqual({ x: 45, y: 41 });
      expect(result.healersDeadTick).not.toBeNull();
    }
    expect(steppedNorth).toBe(true);
  });

  it("leaves the dispenser with at least 22 of the second call", () => {
    for (let seed = 1; seed <= 8; seed++) {
      let most = 0;
      play({ ...options, seed }, ["s", "s", "s", "s", "s", "s"], (game) => {
        const { inventory } = game.participants.find(({ role }) => role === "healer")!.player;
        if (waveSeconds(game.ticks) >= 40) {
          most = Math.max(most, inventory.count(game.poisonCall));
        }
      });
      expect(most).toBeGreaterThanOrEqual(22);
    }
  });

  it("steps out to repair only with the healer player on the block", () => {
    for (let seed = 1; seed <= 8; seed++) {
      let steppedOut = false;
      play({ ...options, seed }, ["s", "s", "s", "s", "s", "s"], (game) => {
        const { position } = game.defender;
        if (!steppedOut && waveSeconds(game.ticks) >= 45 && position.x === 46 && position.y === 34) {
          steppedOut = true;
          const healer = game.participants.find(({ role }) => role === "healer")!.player.position;
          expect(healer).toEqual({ x: 46, y: 39 });
        }
      });
      expect(steppedOut).toBe(true);
    }
  });

  it("brings the 42s onto the block spot before stepping out", () => {
    for (let seed = 1; seed <= 8; seed++) {
      let at: Tile | undefined;
      play({ ...options, seed }, ["s", "s", "s", "s", "s", "s"], (game) => {
        if (game.ticks === waveTick(48.0)) {
          at = game.healers.list.find((healer) => healer.id === 5)?.position;
        }
      });
      expect(at).toEqual({ x: 47, y: 39 });
    }
  });

  it("picks one stall for a wave that would miss 60.0, and holds the check for the last death", () => {
    const random = { ...options, healerControl: HEALER_SCENARIOS.random };
    // most waves end by 60.0 now, so this checks every extended one in the first 30 seeds
    const extended = Array.from({ length: 30 }, (_, i) =>
      play({ ...random, seed: i + 1 }, ["s", "s", "s", "s", "s", "s"]),
    ).filter((result) => result.notes.some((note) => note.label.startsWith("extended")));
    expect(extended.length).toBeGreaterThan(0);
    for (const result of extended) {
      expect(result.notes.filter((note) => note.label.startsWith("extended"))).toHaveLength(1);
      // the shortest stall that covers the last death can outlast it
      expect(result.waveEndTick).toBeGreaterThanOrEqual(result.healersDeadTick!);
      expect(waveSeconds(result.waveEndTick!)).toBeLessThanOrEqual(66);
    }
  });

  it("holds the multikill for a slow multi when an earlier runner is late to the stack, and ends the wave at 61.8", () => {
    // the 2nd attacker holds the block instead of the cannon, which leaves the stray to the trap
    const best = { ...options, healerControl: HEALER_SCENARIOS.best };
    const result = play({ ...best, seed: 6 }, ["s", "e", "e", "s", "s", "s"]);
    expect(result.notes.map((note) => note.label)).toContain("held the multikill until 55.8");
    expect(result.waveEndTick).toBe(waveTick(61.8));
  });

  it("has the collector shoot a runner the empty trap left alive", () => {
    // the 54.0 multikill spends both charges on two kills, with runner 6 far west
    const random = { ...options, healerControl: HEALER_SCENARIOS.random };
    const result = play({ ...random, seed: 18 }, ["s", "e", "w", "s", "s", "s"]);
    expect(result.notes.map((note) => note.label)).toContain("called shoot runner for the empty trap");
    expect(result.waveEndTick).toBe(waveTick(66.6));
  });

  it("steps south for the multikill, which leaves a last east runner's way to the stack clear", () => {
    const best = { ...options, healerControl: HEALER_SCENARIOS.best };
    for (let seed = 1; seed <= 8; seed++) {
      const result = play({ ...best, seed }, ["w", "w", "s", "s", "s", "e"]);
      expect(result.waveEndTick).toBe(waveTick(60.0));
    }
  });

  it("holds the multikill until 60.0 for a last runner spawned at 42.0 that goes west, and ends the wave at 63.0", () => {
    const best = { ...options, healerControl: HEALER_SCENARIOS.best };
    const result = play({ ...best, seed: 1 }, ["w", "w", "e", "s", "s", "w"]);
    expect(result.notes.map((note) => note.label)).toContain("held the multikill until 60.0");
    expect(result.waveEndTick).toBe(waveTick(63.0));
  });

  it("doesn't hold the multikill for a last runner that goes west", () => {
    const result = play({ ...options, seed: 1 }, ["s", "s", "s", "s", "s", "w"]);
    expect(result.notes.map((note) => note.label)).not.toContain("held the multikill until 57.0");
  });

  it("doesn't extend a wave that ends by 60.0", () => {
    const result = play({ ...options, seed: 1 }, ["s", "s", "s", "s", "s", "s"]);
    expect(result.waveEndTick).toBe(waveTick(60.0));
    expect(result.notes.filter((note) => note.label.startsWith("extended"))).toEqual([]);
  });

  // a defender off script leaves the 42s spawning late, which once sent the healer after rps instead
  it("holds the block for the 42s and 48s before any rp, however the wave goes", () => {
    const idle = defenderScript({
      id: "idle",
      name: "Idle",
      role: "defender",
      waves: [6],
      *run(d) {
        yield* d.waitUntilTime(600);
      },
    });
    const earlyRps: string[] = [];
    for (const healerControl of Object.values(HEALER_SCENARIOS)) {
      const eaten = new Map<number, number>();
      play(
        { ...options, scripts: { defender: scriptOf(idle) }, healerControl, maxTicks: 120 },
        ["s", "s", "s", "s", "s", "s"],
        (game) => {
          for (const healer of game.healers.list) {
            const lastAlive = game.healers.deathTicks().slice(4).includes(null);
            const callChanged = waveSeconds(game.ticks) > 60.6;
            const ate = healer.foodsEaten > (eaten.get(healer.id) ?? 0);
            if (ate && healer.id <= 4 && waveSeconds(game.ticks) >= 45 && lastAlive && !callChanged) {
              earlyRps.push(`healer ${healer.id} on tick ${game.ticks}`);
            }
            eaten.set(healer.id, healer.foodsEaten);
          }
        },
      );
    }
    expect(earlyRps).toEqual([]);
  });
});
