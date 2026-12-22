import { describe, expect, it } from "vitest";
import type { Game } from "../../sim/game";
import type { PoisonFood } from "../../sim/items/items";
import { presetWave } from "../../sim/scripting/preset";
import { play } from "../../sim/scripting/sweep";
import { sameTile, tile } from "../../sim/tile";
import { waveTick } from "../../sim/wave/schedule";
import { preset } from "../catalog";

const [WORMS, TOFU, MEAT] = ["poisoned-worms", "poisoned-tofu", "poisoned-meat"] as const;

describe("W5 Yolo", () => {
  const options = { ...presetWave(preset("Yolo", 5)), depth: 1, maxTicks: 260, attackersPotted: true };
  // the seeds, movements and calls of the recordings this came from
  const good = { ...options, seed: 1797894745784, forcedCalls: { healer: [WORMS, TOFU] } };
  const bad = { ...options, seed: 1797889974106, forcedCalls: { healer: [WORMS, MEAT] } };
  const GOOD_MOVES = ["ss", "s", "e", "s", "e"];
  const BAD_MOVES = ["sw", "s", "s", "ws", "s"];

  // the friends chat texts typed by the seat
  function typedBy(seat: string, run: (onTick: (game: Game) => void) => unknown): string[] {
    const typed: string[] = [];
    run((game) => {
      for (const { tick, from, channel, text } of game.messages) {
        const sender = game.participants.find(({ player }) => player === from)?.seat;
        if (tick === game.ticks && channel === "friends" && sender === seat) {
          typed.push(text.toLowerCase());
        }
      }
    });
    return typed;
  }

  it("ends on 48.0 after a good yolo, on its recorded seed", () => {
    const result = play(good, GOOD_MOVES);
    expect(result.failures).toEqual([]);
    expect(result.waveEndTick).toBe(waveTick(48.0));
  });

  it("ends on 51.0 after a bad yolo, on its recorded seed", () => {
    const result = play(bad, BAD_MOVES);
    expect(result.failures).toEqual([]);
    expect(result.waveEndTick).toBe(waveTick(51.0));
  });

  it.each([
    { name: "good yolo", wave: good },
    { name: "bad yolo", wave: bad },
  ])("kills every runner by 51.0 after a $name, whichever way the last three go first", ({ wave }) => {
    const moves = ["s", "e", "w"];
    const perms = moves.flatMap((third) => moves.flatMap((fourth) => moves.map((fifth) => [third, fourth, fifth])));
    const late = perms.filter((perm) => {
      const { deathTicks } = play({ ...wave, seed: 1 }, ["s", "s", ...perm]);
      return deathTicks.some((tick) => tick === null || tick > waveTick(51.0));
    });
    expect(late).toEqual([]);
  });

  it.each<{ call: PoisonFood; stock: Partial<Record<PoisonFood, number>> }>([
    { call: WORMS, stock: { [WORMS]: 15, [TOFU]: 10 } },
    { call: MEAT, stock: { [MEAT]: 15, [TOFU]: 10 } },
    { call: TOFU, stock: { [TOFU]: 15, [WORMS]: 10 } },
  ])("stocks 15 $call and 10 of one other food", ({ call, stock }) => {
    const carried: Partial<Record<PoisonFood, number>> = {};
    play({ ...options, seed: 1, forcedCalls: { healer: [call] } }, [], (game) => {
      if (game.ticks === waveTick(7.2)) {
        const healer = game.participants.find(({ role }) => role === "healer")!.player;
        for (const food of [WORMS, TOFU, MEAT]) {
          const count = healer.inventory.count(food);
          if (count > 0) {
            carried[food] = count;
          }
        }
      }
    });
    expect(carried).toEqual(stock);
  });

  it("has the healer step up to (45,41) right after the 6s's first food", () => {
    let position = tile(0, 0);
    play(good, GOOD_MOVES, (game) => {
      if (game.ticks === waveTick(13.2)) {
        position = game.participants.find(({ role }) => role === "healer")!.player.position;
      }
    });
    expect(position).toEqual(tile(45, 41));
  });

  it("has the healer call only a bad yolo", () => {
    expect(typedBy("healer", (onTick) => play(bad, BAD_MOVES, onTick))).toContain("bad");
    expect(typedBy("healer", (onTick) => play(good, GOOD_MOVES, onTick))).not.toContain("bad");
  });

  it("multikills with a last west runner the collector blocked, on its recorded seed", () => {
    const west = { ...options, seed: 1797897287695, forcedCalls: { healer: [WORMS, TOFU] } };
    const result = play(west, ["es", "s", "w", "s", "w"]);
    expect(result.failures).toEqual([]);
    expect(result.allDeadTick).toBeLessThan(waveTick(48.0));
  });

  it.each([
    { name: "steps 2 north at 36.0 for an east runner on its way", moves: ["s", "s", "s", "e", "s"], north: true },
    { name: "goes straight to the repair without one", moves: ["s", "s", "s", "s", "s"], north: false },
  ])("has a defender who $name, after a bad yolo", ({ moves, north }) => {
    let steppedNorth = false;
    play({ ...bad, seed: 1 }, moves, (game) => {
      steppedNorth ||= game.ticks === waveTick(36.6) && sameTile(game.defender.position, tile(46, 37));
    });
    expect(steppedNorth).toBe(north);
  });

  it("has the defender and collector lure the 36s to the east side of the cannon after a bad yolo", () => {
    const arrived = new Set<string>();
    play(bad, BAD_MOVES, (game) => {
      for (const { role, player } of game.participants) {
        if (game.ticks < waveTick(45.0) && sameTile(player.position, tile(40, 31))) {
          arrived.add(role);
        }
      }
    });
    expect([...arrived].sort()).toEqual(["collector", "defender"]);
  });
});
