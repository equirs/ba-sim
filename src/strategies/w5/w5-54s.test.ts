import { describe, expect, it } from "vitest";
import type { Game } from "../../sim/game";
import { waveTick } from "../../sim/wave/schedule";
import { presetWave } from "../../scripting/preset";
import { play, sweep } from "../../scripting/run/sweep";
import { HENKE_MAINSTACK, SHIR_MAINSTACK } from "../../ba-sim/tiles";
import { sameTile, tile, type Tile } from "../../sim/tile";
import { preset } from "../catalog";

describe("W5 54s", () => {
  const options = { ...presetWave(preset("54s", 5)), depth: 1, maxTicks: 220, attackersPotted: true };
  // the seed and movements these tests play
  const recorded = { ...options, seed: 1793843797913 };

  // a 51.0 takes good rng, so the seed only has to pass
  it("ends by 54.0 on its recorded seed and movements", () => {
    const result = play(recorded, ["ss", "ss", "s", "e", "s"]);
    expect(result.failures).toEqual([]);
    expect(result.allDeadTick).toBe(waveTick(45.0));
    expect(result.waveEndTick).toBeLessThanOrEqual(waveTick(54.0));
  });

  it.each([
    { name: "two east-like runners break the trap early", movements: ["e", "s", "s", "s", "s"] },
    { name: "a late runner misses the 42.0 multikill", movements: ["s", "s", "s", "s", "e"] },
    { name: "no runner has died by 30.0", movements: ["w", "w", "s", "s", "s"] },
  ])("kills every runner by 54.0 when $name", ({ movements }) => {
    const result = play({ ...options, seed: 1 }, movements);
    expect(result.allDeadTick).toBeLessThanOrEqual(waveTick(54.0));
  });

  it("specs the 36s fighter from 1 south of its spawn, and the 2a leaves right after its 36s ranger spec", () => {
    const at: Record<string, Tile> = {};
    play({ ...options, seed: 2 }, [], (game) => {
      for (const { seat, player } of game.participants) {
        if (game.ticks === waveTick(36.0) && seat === "main attacker") {
          at.main = { ...player.position };
        }
        if (game.ticks === waveTick(37.8) && seat === "2nd attacker") {
          at.secondAttacker = { ...player.position };
        }
      }
    });
    expect(sameTile(at.main!, tile(24, 46))).toBe(true);
    // on its way east, where waiting for the last fighter to die kept it at (16,45)
    expect(at.secondAttacker!.x).toBeGreaterThan(19);
  });

  it("has the healer type the end after a 51p that misses 51.0, which the main holds the check to", () => {
    const typed: string[] = [];
    const result = play({ ...options, seed: 7 }, [], (game) => {
      for (const { tick, from, channel, text } of game.messages) {
        const seat = game.participants.find(({ player }) => player === from)?.seat;
        if (tick === game.ticks && channel === "friends" && seat === "healer") {
          typed.push(text);
        }
      }
    });
    expect(typed).toContain("54");
    expect(result.waveEndTick).toBe(waveTick(54.0));
  });

  it("saves the last food for the 18s when a red is on its way to the 24s", () => {
    const { waveEndTick } = play({ ...options, seed: 1798652304355 }, []);
    expect(waveEndTick).toBe(waveTick(51.0));
  });

  it("fake multis at 36.0 when a runner died by 30.0, and reaches the egg launcher sooner", () => {
    let at43: Tile = tile(0, 0);
    const result = play({ ...options, seed: 2 }, ["s", "s", "s", "s", "s"], (game) => {
      if (game.ticks === waveTick(43.2)) {
        at43 = game.defender.position;
      }
    });
    expect(result.notes.map((note) => note.label)).toContain("fake multi, then the egg launcher");
    expect(sameTile(at43, tile(40, 33))).toBe(true);
    expect(result.allDeadTick).toBeLessThanOrEqual(waveTick(54.0));
  });

  it.each([
    { name: "the fourth runner moved east", movements: ["ss", "s", "s", "e", "s"] },
    { name: "the third runner is still bound for the mainstack", movements: ["sw", "e", "s", "s", "s"] },
  ])("multikills instead of a fake multi when $name", ({ movements }) => {
    const result = play({ ...options, seed: 1 }, movements);
    expect(result.notes.map((note) => note.label)).not.toContain("fake multi, then the egg launcher");
    expect(result.allDeadTick).toBeLessThanOrEqual(waveTick(54.0));
  });

  it("fake multis with two runners off the food at 36.0", () => {
    const result = play({ ...options, seed: 1 }, ["s", "s", "s", "w", "s"]);
    expect(result.notes.map((note) => note.label)).toContain("fake multi, then the egg launcher");
    expect(result.allDeadTick).toBeLessThanOrEqual(waveTick(54.0));
  });

  it("holds the multikill until 54.0 for a last runner that spawns late and goes west", () => {
    const result = play({ ...options, seed: 1 }, ["sw", "ws", "s", "s", "w"]);
    expect(result.notes.map((note) => note.label)).toContain("multikilled at 54.0 for a runner that came late");
    expect(result.allDeadTick).toBe(waveTick(57.0));
    // no "51p" while the multikill waits, so no max cape moves the check to 57.0
    expect(result.waveEndTick).toBe(waveTick(60.0));
  });

  it("drops a Henke mainstack for a first runner that goes west and south", () => {
    let mainstack = 0;
    let shir = 0;
    play({ ...options, seed: 1 }, ["ws", "s", "s", "s", "s"], (game) => {
      if (game.ticks === waveTick(18.0)) {
        mainstack = game.ground.at(HENKE_MAINSTACK).length;
        shir = game.ground.at(SHIR_MAINSTACK).length;
      }
    });
    expect(mainstack).toBeGreaterThan(0);
    expect(shir).toBe(0);
  });

  it("blocks a second runner's west crash so it stops short of the cannon and joins the fake multi", () => {
    let at30: Tile = tile(0, 0);
    const result = play({ ...options, seed: 1 }, ["ss", "sw", "s", "s", "s"], (game) => {
      if (game.ticks === waveTick(30.0)) {
        at30 = game.runners.byId(2)!.position;
      }
    });
    const labels = result.notes.map((note) => note.label);
    expect(labels).toContain("blocked the second runner's west crash");
    expect(labels).toContain("fake multi, then the egg launcher");
    expect(sameTile(at30, tile(39, 36))).toBe(true);
    expect(result.waveEndTick).toBeLessThanOrEqual(waveTick(54.0));
  });

  it.each(["ss", "se"])("walks on when the second runner's crash roll is %s", (second) => {
    const result = play({ ...options, seed: 1 }, ["ss", second, "s", "s", "s"]);
    expect(result.notes.map((note) => note.label)).not.toContain("blocked the second runner's west crash");
  });

  it("holds the healer on the defender's trap food tile until the defender steps off, so runners can't phase through", () => {
    // seed 21: the defender stands on the trap food with runners left until 48.6. Sweeps never leave the healer there,
    // so this puts it there, as a feed on a healer standing on the trap did
    let phasedOnTheTrap = false;
    let healerLeftOn = 0;
    const result = play({ ...options, seed: 21 }, [], (game) => {
      const healer = game.participants.find(({ role }) => role === "healer")!.player;
      if (game.ticks === waveTick(46.2)) {
        healer.position = tile(45, 35);
      }
      phasedOnTheTrap ||= sameTile(game.defender.position, tile(45, 35)) && game.defender.phased;
      if (healerLeftOn === 0 && game.ticks > waveTick(46.2) && !sameTile(healer.position, tile(45, 35))) {
        healerLeftOn = game.ticks;
      }
    });
    expect(phasedOnTheTrap).toBe(false);
    expect(healerLeftOn).toBeGreaterThan(waveTick(48.6));
    expect(result.waveEndTick).toBe(waveTick(54.0));
  });

  it("feeds the 24s at 30.0 when it chases a defender who stopped to block", () => {
    const result = play({ ...options, seed: 2 }, ["ss", "sw", "s", "s", "s"]);
    expect(result.notes.map((note) => note.label)).not.toContain(
      "missed the 30.0 food, so the 24s took a second call food",
    );
    expect(result.waveEndTick).toBe(waveTick(54.0));
  });

  // sweeps never miss the 30.0 food, so this moves the 24s out of reach just before it lands
  function missThirtyFood(tiles: number): (game: Game) => void {
    return (game) => {
      if (game.ticks === waveTick(29.4)) {
        const healer = game.healers.list.find(({ id }) => id === 4)!;
        healer.position = tile(healer.position.x - tiles, healer.position.y);
      }
    };
  }

  it("gives the 24s a second call food after missing the 30.0 and 30.6 foods, which the reds still bring in by 54.0", () => {
    const first = { ...options, seed: 4, pidOrder: "scroller-first" } as const;
    const result = play(first, ["s", "s", "s", "s", "s"], missThirtyFood(5));
    expect(result.notes.map((note) => note.label)).toContain(
      "missed the 30.0 food, so the 24s took a second call food",
    );
    expect(result.waveEndTick).toBeLessThanOrEqual(waveTick(54.0));
  });

  it.each(["scroller-first", "scroller-last"] as const)("lands a missed 30.0 food at 30.6, %s", (pidOrder) => {
    const result = play({ ...options, seed: 1, pidOrder }, ["s", "s", "s", "s", "s"], missThirtyFood(3));
    expect(result.notes.map((note) => note.label)).toContain("landed the 24s's last first call food at 30.6");
    expect(result.waveEndTick).toBeLessThanOrEqual(waveTick(54.0));
  });

  it("uses a code's food on the live call, whichever it is", () => {
    for (let seed = 1; seed <= 6; seed++) {
      const result = play({ ...options, seed }, ["s", "s", "s", "s", "s"]);
      expect(result.failures).toEqual([]);
      expect(result.healerDeathTicks.every((tick) => tick !== null)).toBe(true);
    }
  });
});

describe("W5 54s west start", () => {
  const west = presetWave(preset("54s", 5), { params: { defender: { westStart: true } } });
  const options = { ...west, depth: 1, maxTicks: 220, attackersPotted: true };
  const FAKE_MULTI = "fake multi, then the egg launcher";
  // outside the test, as in wave-5.test.ts, since a full test run slows it past the timeout
  const firstCalls = sweep({ ...options, seed: 1, maxTicks: waveTick(30.0) + 1 });

  it("kills the first two runners as recorded and ends by 54.0 on its recorded seed", () => {
    const result = play({ ...options, seed: 1797553972420 }, ["es", "e", "s", "s", "e"]);
    expect(result.deathTicks.slice(0, 2)).toEqual([waveTick(28.8), waveTick(31.8)]);
    expect(result.notes.map((note) => note.label)).toContain(FAKE_MULTI);
    expect(result.waveEndTick).toBeLessThanOrEqual(waveTick(54.0));
  });

  it("kills a runner by 30.0 on every perm", () => {
    const late = firstCalls.filter(({ deathTicks }) => {
      return !deathTicks.some((tick) => tick !== null && tick <= waveTick(30.0));
    });
    expect(late.map(({ movements }) => movements.join(""))).toEqual([]);
  });

  it("multikills instead of a fake multi when the last runner went west", () => {
    const result = play({ ...options, seed: 1 }, ["s", "s", "s", "s", "w"]);
    expect(result.notes.map((note) => note.label)).not.toContain(FAKE_MULTI);
    expect(result.allDeadTick).toBeLessThanOrEqual(waveTick(54.0));
  });

  // the west start leaves 4 foods on the trap, 2 short for the 3 runners left after an east fourth runner
  it("drops the missing trap food as it steps off for the multikill", () => {
    const result = play({ ...options, seed: 1 }, ["s", "s", "w", "e", "s"]);
    expect(result.allDeadTick).toBe(waveTick(45.0));
  });
});
