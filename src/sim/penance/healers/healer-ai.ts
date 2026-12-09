import type { Game } from "../../game";
import { npcCanSee } from "../../map/line-of-sight";
import { HEALER_POISON } from "../../health/poison";
import { deathTick } from "../npc-death";
import { penanceStep } from "../penance-step";
import type { Rng } from "../../rng";
import type { Runner } from "../runners/runner";
import { chebyshev, sameTile, tile, type Tile } from "../../tile";
import type { Healer, HealerTarget } from "./healer";
import { healerRule, luresSeat, type LureTarget } from "./healer-control";
import { narniaDestination } from "./narnia-roam";
import { heldByRedClick } from "../red-click-hold";

// ticks after spraying a runner before searching for a player, every tick from then on
const PLAYER_SEARCH_DELAY = 3;
// ticks after spraying a player before searching for a runner, and how often the search repeats
const RUNNER_SEARCH_DELAY = 5;
const RUNNER_SEARCH_INTERVAL = 3;
const RUNNER_SEARCH_RANGE = 5;
const ROAM_ODDS = 8;
// a square around the spawn. Logs (2026-12-04) rule out 30 (a healer roamed 31 south) and fit 40 to 60 about equally
const ROAM_RADIUS = 60;

/** Advances a healer one tick: poison and death first, then its targets, as Healer Mechanics and Micro describes. */
export function tickHealer(game: Game, healer: Healer): void {
  healer.previousPosition = healer.position;
  if (healer.despawnIn !== null) {
    healer.despawnIn--;
    return;
  }
  healer.tickPoisonAndRegen(game.ticks);
  if (dies(game, healer)) {
    return;
  }
  if (healer.stun.holds(game.ticks)) {
    return;
  }
  if (healer.zombie) {
    step(game, healer);
    return;
  }
  healer.target = validTarget(game, healer);
  if (healer.target === null) {
    healer.target = search(game, healer);
    healer.targetsTaken += healer.target === null ? 0 : 1;
    healer.narniaPicked &&= healer.target === null;
  }
  if (healer.target !== null) {
    pursue(game, healer, healer.target);
  } else if (healer.lastSprayed !== null) {
    roam(game, healer);
  }
}

// kills a healer out of hitpoints once its death takes effect, and returns whether it did
function dies(game: Game, healer: Healer): boolean {
  if (healer.hitpoints > 0 || healer.zombie) {
    return false;
  }
  const diedOn = deathTick(healer.hits, () => false) ?? game.ticks;
  if (diedOn > game.ticks) {
    return false;
  }
  game.healers.kill(game, healer, diedOn);
  return true;
}

// a target runner that left the arena sends the healer to the players at once
function validTarget(game: Game, healer: Healer): HealerTarget | null {
  const { target } = healer;
  if (target?.kind === "runner" && !game.runners.list.includes(target.runner)) {
    healer.lastSprayed = "runner";
    healer.nextSearchOn = game.ticks;
    return null;
  }
  return target;
}

function search(game: Game, healer: Healer): HealerTarget | null {
  if (healer.lastSprayed === null) {
    return randomPlayer(game, healer);
  }
  if (game.ticks < healer.nextSearchOn) {
    return null;
  }
  if (healer.lastSprayed === "runner") {
    return randomPlayer(game, healer);
  }
  healer.nextSearchOn = game.ticks + RUNNER_SEARCH_INTERVAL;
  return randomRunner(game, healer);
}

function randomPlayer(game: Game, healer: Healer): HealerTarget | null {
  const seen = game.participants.filter(({ player }) => npcCanSee(game.map, healer.position, player.position));
  const { prefer = [] } = healerRule(game.options.healerControl, healer.id);
  const role = prefer.find((wanted) => seen.some((seat) => seat.role === wanted));
  const rolled = pick(game.healerRng, role === undefined ? seen : seen.filter((each) => each.role === role));
  const lure = nextLure(game, healer);
  const seat = seen.find((each) => luresSeat(lure, each.seat)) ?? rolled;
  return seat === null ? null : { kind: "player", player: seat.player };
}

function randomRunner(game: Game, healer: Healer): HealerTarget | null {
  const inRange = game.runners.list.filter(
    (runner) =>
      !runner.dying &&
      runner.despawnIn === null &&
      chebyshev(healer.position, runner.position) <= RUNNER_SEARCH_RANGE &&
      npcCanSee(game.map, healer.position, runner.position),
  );
  const runner = pickRunner(game, healer, inRange);
  return runner === null ? null : { kind: "runner", runner };
}

function pickRunner(game: Game, healer: Healer, inRange: readonly Runner[]): Runner | null {
  const forced = healerRule(game.options.healerControl, healer.id).runner;
  const lure = nextLure(game, healer);
  const lured = inRange.find((runner) => runner.id === lure);
  if (forced === undefined || inRange.length === 0) {
    const rolled = pick(game.healerRng, inRange);
    return lured ?? rolled;
  }
  return lured ?? (forced === "oldest" ? inRange[0]! : inRange.at(-1)!);
}

function nextLure(game: Game, healer: Healer): LureTarget {
  return healerRule(game.options.healerControl, healer.id).lures?.[healer.targetsTaken] ?? null;
}

function pick<T>(rng: Rng, from: readonly T[]): T | null {
  return from.length === 0 ? null : from[rng.nextInt(from.length)]!;
}

// a spray before the step leaves last tick's destination in place, which the healer then walks to while idle: a target
// that ran into range leaves it up to 2 tiles away
function pursue(game: Game, healer: Healer, target: HealerTarget): void {
  if (spray(game, healer, target) || heldByRedClick(game, { kind: "healer", id: healer.id }, healer.position)) {
    return;
  }
  healer.destination = closestAdjacentTile(game, healer.position, targetTile(target));
  step(game, healer);
  spray(game, healer, target);
}

/** Returns the destination of the healer's next step, which follows its target's current tile. */
export function nextDestination(game: Game, healer: Healer): Tile {
  const { target, position } = healer;
  // the step off a target's own tile is random, and reading it mustn't roll
  return target === null || sameTile(position, targetTile(target))
    ? healer.destination
    : closestAdjacentTile(game, position, targetTile(target));
}

function spray(game: Game, healer: Healer, target: HealerTarget): boolean {
  const at = targetTile(target);
  const nextTo = Math.abs(healer.position.x - at.x) + Math.abs(healer.position.y - at.y) === 1;
  if (!nextTo || (target.kind === "player" && !npcCanSee(game.map, healer.position, at))) {
    return false;
  }
  healer.target = null;
  healer.lastSprayed = target.kind;
  healer.sprayedOn = game.ticks;
  healer.nextSearchOn = game.ticks + (target.kind === "player" ? RUNNER_SEARCH_DELAY : PLAYER_SEARCH_DELAY);
  if (target.kind === "runner") {
    target.runner.heal();
  }
  if (target.kind === "player") {
    game.healers.playerSprays.push({ healer: healer.id, player: target.player, tick: game.ticks });
    const { poison } = target.player.health;
    if (!poison.active) {
      game.message("You have been poisoned!", target.player);
    }
    poison.poison(HEALER_POISON, game.ticks);
  }
  return true;
}

function targetTile(target: HealerTarget): Tile {
  return target.kind === "player" ? target.player.position : target.runner.position;
}

/**
 * Returns the tile next to the target, north, south, east or west of it, that is closest to the healer. A healer on
 * the target's own tile steps off in a random direction.
 */
function closestAdjacentTile(game: Game, from: Tile, to: Tile): Tile {
  const around = [tile(to.x, to.y + 1), tile(to.x, to.y - 1), tile(to.x + 1, to.y), tile(to.x - 1, to.y)];
  if (sameTile(from, to)) {
    return around[game.healerRng.nextInt(around.length)]!;
  }
  const distance = (t: Tile) => (t.x - from.x) ** 2 + (t.y - from.y) ** 2;
  return around.reduce((best, t) => (distance(t) < distance(best) ? t : best));
}

// the roam destination can be outside the arena, and the healer keeps walking toward it until it rolls another
function roam(game: Game, healer: Healer): void {
  if (heldByRedClick(game, { kind: "healer", id: healer.id }, healer.position)) {
    return;
  }
  const { roam: mode = "random" } = healerRule(game.options.healerControl, healer.id);
  const { x, y } = game.layout.healerSpawn;
  if (mode === "narnia") {
    // once per roam, so the healer walks to one far tile rather than away from the healer player's every step
    if (!healer.narniaPicked) {
      healer.narniaPicked = true;
      healer.destination = narniaDestination(game);
    }
  } else if (mode === "random" && game.healerRng.nextInt(ROAM_ODDS) === 0) {
    const offset = () => game.healerRng.nextInt(2 * ROAM_RADIUS + 1) - ROAM_RADIUS;
    healer.destination = tile(x + offset(), y + offset());
  }
  step(game, healer);
}

function step(game: Game, healer: Healer): void {
  const next = penanceStep(game, healer.position, healer.destination);
  if (!sameTile(next, healer.position)) {
    healer.steppedOn = game.ticks;
  }
  healer.position = next;
}
