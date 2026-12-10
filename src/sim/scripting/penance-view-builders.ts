import { penanceStep } from "../penance/penance-step";
import type { Game } from "../game";
import type { GroundItem } from "../items/ground-items";
import type { Healer, HealerTarget } from "../penance/healers/healer";
import { nextDestination } from "../penance/healers/healer-ai";
import type { Runner } from "../penance/runners/runner";
import { tile, type Tile } from "../tile";
import type { HealerTargetView, HealerView, ItemView, RunnerView } from "./module/core/api";

export function viewRunner(game: Game, runner: Runner): RunnerView {
  return {
    id: runner.id,
    sighting: runner.id,
    idCertain: true,
    position: copyTile(runner.position),
    destination: copyTile(runner.destination),
    target: runner.target === null ? null : viewItem(runner.target),
    cycleTick: runner.cycleTick,
    movementCount: runner.movementCount,
    ticksStandingStill: runner.ticksStandingStill,
    hitpoints: runner.hitpoints,
    eggHits: game.cannon.hitsOn(runner),
    dying: runner.dying,
    stunned: runner.stun.holds(game.ticks),
    deathCounted: runner.deathCounted,
    freeMovements: [...runner.freeMovements],
    spawnedOn: runner.spawnedOn,
  };
}

export function viewHealer(game: Game, healer: Healer): HealerView {
  return {
    id: healer.id,
    sighting: healer.id,
    idCertain: true,
    position: copyTile(healer.position),
    destination: copyTile(healer.destination),
    nextPosition: penanceStep(game, healer.position, nextDestination(game, healer)),
    target: healer.target === null ? null : viewHealerTarget(healer.target),
    hitpoints: healer.hitpoints,
    estimatedHitpoints: healer.estimatedHitpoints,
    maxHitpoints: healer.maxHitpoints,
    poisonDamage: healer.poisonDamage,
    nextPoisonHit: healer.nextPoisonOn,
    eggDamageNextTick: game.cannon.damageNextTick(healer, game.ticks),
    eggHits: game.cannon.hitsOn(healer),
    foodsEaten: healer.foodsEaten,
    spawnedOn: healer.spawnedOn,
    dying: healer.dying,
    stunned: healer.stun.holds(game.ticks),
    deathCounted: healer.deathCounted,
    zombie: healer.zombie,
    sprayed:
      healer.lastSprayed === null || healer.sprayedOn === null
        ? null
        : { kind: healer.lastSprayed, tick: healer.sprayedOn },
  };
}

function viewHealerTarget(target: HealerTarget): HealerTargetView {
  return target.kind === "player"
    ? { kind: "player", position: copyTile(target.player.position) }
    : { kind: "runner", id: target.runner.id };
}

export function viewItem(item: GroundItem): ItemView {
  return { kind: item.kind, tile: copyTile(item.tile) };
}

export function copyTile(t: Tile): Tile {
  return tile(t.x, t.y);
}
