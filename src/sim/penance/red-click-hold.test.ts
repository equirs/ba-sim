import { describe, expect, it } from "vitest";
import type { Target } from "../commands/commands";
import { NO_RUNES, tryCast } from "../commands/spell-cast";
import { startInteraction } from "../commands/interactions";
import { testGame } from "../test-game";
import { chebyshev, sameTile, tile } from "../tile";
import { tickUntil } from "./healers/healer-test-game";

const OPEN_FLOOR = tile(30, 25);
const EGG = tile(32, 27);
const TAKE_EGG: Target = { kind: "ground-item", tile: EGG, item: "red-egg" };
const SPAWN_CHECK = 10;

function withHealer() {
  const { game, input } = testGame();
  game.defender.position = tile(16, 16);
  tickUntil(game, SPAWN_CHECK);
  const healer = game.healers.list[0]!;
  return { game, input, healer, defender: game.defender };
}

// a healer lured to the defender, who stands under it on their way to an egg (a red click made last tick)
function underHealer(castAt: boolean) {
  const { game, input, healer, defender } = withHealer();
  healer.position = OPEN_FLOOR;
  healer.target = { kind: "player", player: defender };
  defender.position = OPEN_FLOOR;
  defender.castAt = castAt ? { kind: "healer", id: healer.id } : null;
  game.ground.add({ kind: "red-egg", tile: EGG, good: true });
  startInteraction(game, defender, TAKE_EGG);
  defender.redClickedOn = game.ticks;
  return { game, input, healer, defender };
}

describe("red clicks", () => {
  it("fails a cast in range for want of runes, without moving the player", () => {
    const { game, input, healer, defender } = withHealer();
    healer.position = tile(30, 30);
    defender.position = OPEN_FLOOR;
    input.push({ type: "interact", target: { kind: "cast", spell: "Wind Strike", npc: { kind: "healer", id: 1 } } });
    game.tick();
    expect(game.messages.at(-1)?.text).toBe(NO_RUNES);
    expect(defender.castAt).toEqual({ kind: "healer", id: 1 });
    expect(defender.position).toEqual(OPEN_FLOOR);
  });

  it("walks the player to an adjacent tile when they cast at a healer under them", () => {
    const { game, healer, defender } = withHealer();
    healer.position = OPEN_FLOOR;
    defender.position = OPEN_FLOOR;
    tryCast(game, defender, { kind: "cast", spell: "Wind Strike", npc: { kind: "healer", id: healer.id } });
    expect(game.messages.at(-1)?.text).not.toBe(NO_RUNES);
    expect(chebyshev(defender.destination!, OPEN_FLOOR)).toBe(1);
  });

  it("keeps the healer the player cast at from pathing while they stand under it on a red click", () => {
    const { game, healer, defender } = underHealer(true);
    game.tick();
    expect(healer.position).toEqual(OPEN_FLOOR);
    expect(sameTile(defender.position, OPEN_FLOOR)).toBe(false);
  });

  it("lets a healer the player didn't cast at step off their tile", () => {
    const { game, healer } = underHealer(false);
    game.tick();
    expect(sameTile(healer.position, OPEN_FLOOR)).toBe(false);
  });

  it("lasts only a tick when the red click doesn't path", () => {
    const { game, healer, defender } = underHealer(true);
    defender.interaction = null;
    defender.stop();
    game.tick();
    expect(healer.position).toEqual(OPEN_FLOOR);
    game.tick();
    expect(sameTile(healer.position, OPEN_FLOOR)).toBe(false);
  });

  it("keeps the cast through a walk click, so a later red click holds the healer again", () => {
    const { game, input, healer, defender } = underHealer(true);
    input.push({ type: "walk", target: tile(28, 25) });
    game.tick();
    healer.position = defender.position;
    startInteraction(game, defender, TAKE_EGG);
    defender.redClickedOn = game.ticks;
    const under = healer.position;
    game.tick();
    expect(defender.castAt).toEqual({ kind: "healer", id: healer.id });
    expect(healer.position).toEqual(under);
  });

  it("moves the hold to another NPC cast at", () => {
    const { game, healer, defender } = underHealer(true);
    defender.castAt = { kind: "healer", id: healer.id + 1 };
    game.tick();
    expect(sameTile(healer.position, OPEN_FLOOR)).toBe(false);
  });

  it("ends when the player feeds another healer", () => {
    const { game, input, healer, defender } = underHealer(true);
    input.push({ type: "interact", target: { kind: "healer", id: healer.id + 1, food: "poisoned-meat" } });
    game.tick();
    expect(defender.castAt).toBeNull();
  });

  it("holds a fighter under the player who last attacked it, until their pickup lands", () => {
    const { game } = testGame({ spawnCombatNpcs: true, spawnHealers: false, spawnRunners: false });
    const { defender } = game;
    tickUntil(game, SPAWN_CHECK);
    const fighter = game.combat.fighter.list[0]!;
    fighter.target = defender;
    fighter.position = OPEN_FLOOR;
    defender.position = OPEN_FLOOR;
    defender.castAt = { kind: "fighter", id: fighter.id };
    game.ground.add({ kind: "red-egg", tile: OPEN_FLOOR, good: true });
    startInteraction(game, defender, { ...TAKE_EGG, tile: OPEN_FLOOR });
    game.tick();
    expect(defender.interaction).toBeNull();
    expect(fighter.position).toEqual(OPEN_FLOOR);
    expect(fighter.attackedOn).toBeNull();
    game.tick();
    expect(sameTile(fighter.position, OPEN_FLOOR)).toBe(false);
  });

  it("ends the tick after a walk click", () => {
    const { game, input, healer } = underHealer(true);
    input.push({ type: "walk", target: OPEN_FLOOR });
    game.tick();
    expect(healer.position).toEqual(OPEN_FLOOR);
    game.tick();
    expect(sameTile(healer.position, OPEN_FLOOR)).toBe(false);
  });
});
