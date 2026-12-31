import { describe, expect, it } from "vitest";
import { arenaLayout } from "../../sim/arena-layout";
import { GameView } from "../views/game-view";
import { PlayerView } from "../views/player-view";
import type { DefenderScript, HealerScript } from "../script";
import { ScriptedGame } from "./scripted-game";
import waveOneDefBlock from "../../strategies/w1/w1-standard-def";
import { scriptOf } from "../script-info";
import { letLand } from "../../ba-sim/utils/movement/landing";
import { permutations, play, sweep } from "./sweep";
import { testGame } from "../../sim/test-game";
import { tile, type Tile } from "../../sim/tile";

describe("permutations", () => {
  it("lists every combination of free movements per runner", () => {
    expect(permutations(2, 1)).toEqual([
      ["s", "s"],
      ["s", "e"],
      ["s", "w"],
      ["e", "s"],
      ["e", "e"],
      ["e", "w"],
      ["w", "s"],
      ["w", "e"],
      ["w", "w"],
    ]);
    expect(permutations(1, 2)).toHaveLength(9);
  });
});

describe("sweep", () => {
  it("matches playing every permutation, though it plays each distinct wave once", () => {
    const options = { wave: 1, scripts: { defender: scriptOf(waveOneDefBlock) }, depth: 2 };
    const results = sweep(options);
    expect(results).toEqual(results.map(({ movements }) => play(options, movements)));
    expect(new Set(results.map(({ usedMovements }) => usedMovements.join())).size).toBeLessThan(results.length);
  });

  it("splits into the permutations each prefix starts, in the same order", () => {
    const options = { wave: 1, scripts: { defender: scriptOf(waveOneDefBlock) }, depth: 1 };
    const parts = permutations(1, 1).flatMap((prefix) => sweep({ ...options, prefix }));
    expect(parts).toEqual(sweep(options));
  });
});

describe("scripts", () => {
  it("send commands that apply on the next tick, like clicks", () => {
    const ticksSeen: number[] = [];
    const script: DefenderScript = function* (d) {
      ticksSeen.push(d.tick);
      yield* d.walkTo(tile(33, 20));
      ticksSeen.push(d.tick);
    };
    play({ wave: 1, scripts: { defender: script }, depth: 0, maxTicks: 5 }, []);
    // the walk is sent after tick 0 and takes two running ticks
    expect(ticksSeen).toEqual([0, 2]);
  });

  it("tell each call with keepCalling, a tick after the first call and each change, after they end too", () => {
    const script: HealerScript = function* (h) {
      h.keepCalling({ firstCall: "asap" });
      yield* h.wait();
    };
    const scripted = new ScriptedGame({ ...testGame().game.options }, [{ seat: "healer", script }]);
    // by tick: what the defender heard, and the call
    const heard: (string | null)[] = [null];
    const calls: string[] = [scripted.game.call];
    while (scripted.game.ticks < 60) {
      scripted.tick();
      heard.push(scripted.game.horns.heardBy("defender"));
      calls.push(scripted.game.call);
    }
    const changedOn = calls.findIndex((call) => call !== calls[0]);
    expect(heard[1]).toBeNull();
    expect(heard[2]).toBe(calls[0]);
    expect(changedOn).toBeGreaterThan(0);
    expect(heard[changedOn]).toBeNull();
    expect(heard[changedOn + 1]).toBe(calls[changedOn]);
    scripted.dispose();
  });

  it("tell the first call on tick 1 without a quick start", () => {
    const script: HealerScript = function* (h) {
      h.keepCalling({ firstCall: "asap" });
      yield* h.wait();
    };
    const scripted = new ScriptedGame({ ...testGame({ quickStart: false }).game.options }, [
      { seat: "healer", script },
    ]);
    scripted.tick();
    expect(scripted.game.horns.heardBy("defender")).toBe(scripted.game.call);
    scripted.dispose();
  });

  it("hear the partner's call only once they tell it, and wait for it with hearCall", () => {
    const healer: HealerScript = function* (h) {
      h.keepCalling({ firstCall: "asap" });
      yield* h.wait(5);
    };
    const defender: DefenderScript = function* (d) {
      d.note(`heard ${d.heard} told ${d.toTell}`);
      d.note(`heard ${yield* d.hearCall()}`);
    };
    const scripted = new ScriptedGame({ ...testGame().game.options }, [
      { seat: "healer", script: healer },
      { seat: "defender", script: defender },
    ]);
    for (let i = 0; i < 4; i++) {
      scripted.tick();
    }
    const [before, after] = scripted.notes;
    expect(before).toEqual({ label: "heard null told null", tick: 0 });
    expect(after!.label).toBe(`heard ${scripted.game.call}`);
    expect(after!.tick).toBeGreaterThan(1);
    scripted.dispose();
  });

  it("see a runner's first free movement even long after it happened", () => {
    let seen: string | null = null;
    const script: DefenderScript = function* (d) {
      yield* d.walkTo(tile(36, 40));
      yield* d.wait(40);
      seen = yield* d.firstMovementOf(1);
    };
    play({ wave: 1, scripts: { defender: script }, depth: 1, maxTicks: 80 }, ["e", "s"]);
    expect(seen).toBe("east");
  });

  it("don't see penance more than 15 tiles away", () => {
    const seen: boolean[] = [];
    const script: DefenderScript = function* (d) {
      // the defender starts north of the arena, far from the runner spawn
      yield* d.waitUntilTime(3.0);
      seen.push(d.game.runners.length > 0, d.game.runner(1) !== undefined);
      yield* d.walkTo(tile(36, 40));
      seen.push(d.game.runners.length > 0, d.game.runner(1) !== undefined);
    };
    play({ wave: 1, scripts: { defender: script }, depth: 1, maxTicks: 60 }, ["s", "s"]);
    expect(seen).toEqual([false, false, true, true]);
  });

  it("see an action that lands on the next tick, and keep a walk sent after waiting for it", () => {
    const stocked: number[] = [];
    let end: Tile | null = null;
    const script: DefenderScript = function* (d) {
      yield* d.send(d.clicks.stock());
      yield* d.waitUntil(() => d.me.landing);
      stocked.push(d.me.count("tofu"));
      yield* letLand(d);
      stocked.push(d.me.count("tofu"));
      yield* d.send(d.clicks.walk(tile(35, 24)));
      end = d.me.destination ?? d.me.position;
    };
    play({ wave: 1, scripts: { defender: script }, depth: 0, maxTicks: 20 }, []);
    expect(stocked[0]).toBe(0);
    expect(stocked[1]).toBeGreaterThan(0);
    expect(end).toEqual(tile(35, 24));
  });

  it("can't change the game through what they read", () => {
    let position: Tile | undefined;
    const script: DefenderScript = function* (d) {
      yield* d.waitUntil(() => d.game.runner(1) !== undefined);
      position = d.game.runner(1)!.position;
      (position as { x: number }).x = 0;
      position = d.game.runner(1)!.position;
    };
    play({ wave: 1, scripts: { defender: script }, depth: 0, maxTicks: 15 }, []);
    expect(position?.x).not.toBe(0);
  });

  it("see their team by slot and by role", () => {
    let seen: unknown;
    const script: DefenderScript = function* (d) {
      seen = {
        me: d.me.slot,
        scroller: d.game.player(1).name,
        healers: d.game.players("healer").map(({ slot, name }) => `${slot} ${name}`),
        defender: d.game.player(5).position,
      };
      yield* d.wait();
    };
    play({ wave: 1, scripts: { defender: script }, scrollOrder: "AHHCD", depth: 0, maxTicks: 2 }, []);
    expect(seen).toEqual({
      me: 5,
      scroller: "attacker",
      healers: ["2 2nd healer", "3 main healer"],
      defender: arenaLayout(1).startSlots[4],
    });
  });
});

describe("GameView", () => {
  it("shows a healer's next tile, which a wall can keep the same, and which tiles are walkable", () => {
    const { game } = testGame({ seed: 3 });
    while (game.healers.list.length === 0) {
      game.tick();
    }
    const healer = game.healers.list[0]!;
    healer.position = tile(44, 45);
    healer.destination = tile(50, 45);
    const view = new GameView(game);
    expect(view.healers[0]!.nextPosition).toEqual(tile(44, 45));
    healer.destination = tile(30, 45);
    expect(new GameView(game).healers[0]!.nextPosition).toEqual(tile(43, 45));
    expect(view.isWalkable(tile(44, 45))).toBe(true);
    expect(view.isWalkable(tile(45, 46))).toBe(false);
  });

  it("shows a chasing healer's next tile from its target's current tile", () => {
    const { game } = testGame({ seed: 3 });
    while (game.healers.list.length === 0) {
      game.tick();
    }
    const healer = game.healers.list[0]!;
    healer.position = tile(43, 40);
    healer.destination = tile(30, 40);
    healer.target = { kind: "player", player: game.defender };
    game.defender.position = tile(46, 40);
    expect(new GameView(game).healers[0]!.nextPosition).toEqual(tile(44, 40));
  });

  it("shows how many penance the wave has", () => {
    const { game } = testGame({ wave: 9, spawnCombatNpcs: true });
    const { runnersTotal, healersTotal, healersAtOnce, fightersTotal, rangersTotal } = new GameView(game);
    expect({ runnersTotal, healersTotal, healersAtOnce, fightersTotal, rangersTotal }).toEqual({
      runnersTotal: 9,
      healersTotal: 8,
      healersAtOnce: 6,
      fightersTotal: 8,
      rangersTotal: 8,
    });
  });
});

describe("PlayerView", () => {
  it("is in combat while a stall sent now would be refused, up to 16 ticks after a combat hit", () => {
    const { game } = testGame();
    const me = new PlayerView(game, game.defender, 5);
    game.defender.health.queue({ amount: 0, landsOn: game.ticks + 1, style: "damage", combat: true });
    game.tick();
    expect(me.inCombat).toBe(true);
    for (let i = 0; i < 14; i++) {
      game.tick();
    }
    expect(me.inCombat).toBe(true);
    game.tick();
    expect(me.inCombat).toBe(false);
  });
});

describe("seated teammates", () => {
  it("go by their seat's name in the scroll order", () => {
    const { game } = new ScriptedGame({ ...testGame().game.options }, [], "AHHCD");
    expect(game.participants.map(({ name }) => name)).toEqual([
      "Attacker",
      "2nd Healer",
      "Main Healer",
      "Collector",
      "Defender",
    ]);
  });
});
