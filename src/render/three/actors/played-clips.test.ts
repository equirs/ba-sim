import { describe, expect, it } from "vitest";
import { testGame } from "../../../sim/test-game";
import { InputQueue } from "../../../sim/controller";
import { tile } from "../../../sim/tile";
import type { ClipName } from "../models/model-animations";
import { npcStarts, playedClip, playerStarts, type ClipStart } from "./played-clips";

const SPAWN = 10;

// each clip's length in ticks and its priority in the cache
const CLIPS: Partial<Record<ClipName, readonly [ticks: number, priority: number]>> = {
  hit: [2, 5],
  attack: [2, 6],
  drink: [2, 5],
  stock: [9, 7],
};

function clipOf(name: ClipName) {
  const clip = CLIPS[name];
  return clip === undefined ? undefined : { lengths: [], frames: [], seconds: clip[0] * 0.6, priority: clip[1] };
}

const start = (clip: ClipName, tick: number, delay = 0): ClipStart => ({ clip, tick, delay });
const shown = (starts: readonly ClipStart[], now: number) => playedClip(starts, clipOf, now)?.clip ?? null;

describe("the clip an actor shows", () => {
  it("plays from its tick until it ends", () => {
    const starts = [start("attack", 5)];
    expect([4.9, 5, 6.9, 7].map((now) => shown(starts, now))).toEqual([null, "attack", "attack", null]);
    expect(playedClip(starts, clipOf, 6)?.seconds).toBeCloseTo(0.6);
  });

  it("keeps an attack over a later flinch, which doesn't show once the attack ends", () => {
    const starts = [start("attack", 5), start("hit", 6)];
    expect([6.5, 7.5].map((now) => shown(starts, now))).toEqual(["attack", null]);
  });

  it("flinches again once an attack is over", () => {
    expect(shown([start("attack", 5), start("hit", 7)], 7.5)).toBe("hit");
  });

  it("replaces a flinch with an attack, and a potion with a flinch", () => {
    expect(shown([start("hit", 5), start("attack", 5)], 5.5)).toBe("attack");
    expect(shown([start("drink", 5), start("hit", 6)], 6.5)).toBe("hit");
  });

  it("doesn't restart a flinch for a hit during it", () => {
    const starts = [start("hit", 5), start("hit", 6)];
    expect(playedClip(starts, clipOf, 6.5)?.seconds).toBeCloseTo(0.9);
    expect(shown(starts, 7.5)).toBeNull();
  });

  it("waits for an arrow to land, cutting what it replaces as the arrow is fired", () => {
    const starts = [start("drink", 5), start("hit", 6, 1.5)];
    expect([5.9, 6.1, 7.4, 7.6, 9.4, 9.6].map((now) => shown(starts, now))).toEqual([
      "drink",
      null,
      null,
      "hit",
      "hit",
      null,
    ]);
  });

  it("leaves out clips the model lacks", () => {
    expect(shown([start("attack", 5), start("repair", 6)], 6.5)).toBe("attack");
  });
});

// an attacker beside a fighter or ranger, on the tick it first attacks them
function attacked(kind: "fighter" | "ranger") {
  const { game } = testGame({ spawnCombatNpcs: true, spawnHealers: false, spawnRunners: false });
  const player = game.addPlayer(tile(24, 40), "attacker", new InputQueue());
  while (game.ticks < SPAWN) {
    game.tick();
  }
  const npc = game.combat[kind].list[0]!;
  npc.previousPosition = npc.position = tile(24, 41);
  npc.target = player;
  while (npc.attackedOn === null) {
    game.tick();
  }
  return { game, player, npc, tick: npc.attackedOn };
}

// the starts on a tick, with their delays in client cycles
const startsOn = (starts: readonly ClipStart[], tick: number) =>
  starts.filter((each) => each.tick === tick).map(({ clip, delay }) => [clip, Math.round(delay * 30)]);

describe("the order clips start in", () => {
  it("flinches a player at once for a fighter's hit, before their own attack", () => {
    const { game, player, tick } = attacked("fighter");
    player.appearance.play("attack", tick);
    expect(startsOn(playerStarts(game, player), tick)).toEqual([
      ["hit", 0],
      ["attack", 0],
    ]);
  });

  it("flinches a player as a ranger's arrow lands", () => {
    const { game, player, tick } = attacked("ranger");
    // from one tile, 41 cycles and then 10 of flight
    expect(startsOn(playerStarts(game, player), tick)).toEqual([["hit", 51]]);
  });

  it("starts an npc's attack before its flinch from an arrow on the tick", () => {
    const { game, player, npc, tick } = attacked("fighter");
    const shot = { by: player, from: player.position, target: npc, distance: 1, tick } as const;
    game.shots.push({ ...shot, kind: "arrow", arrow: "field-arrow" });
    // drawn from the next tick
    game.tick();
    expect(startsOn(npcStarts(game, npc), tick)).toEqual([
      ["attack", 0],
      ["hit", 51],
    ]);
  });
});
