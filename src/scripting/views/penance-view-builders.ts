import { penanceStep } from "../../sim/penance/penance-step";
import type { Game } from "../../sim/game";
import type { GroundItem } from "../../sim/items/ground-items";
import type { Healer } from "../../sim/penance/healers/healer";
import { nextDestination } from "../../sim/penance/healers/healer-ai";
import type { Runner } from "../../sim/penance/runners/runner";
import { tile, type Tile } from "../../sim/tile";
import type { CombatNpc } from "../../sim/penance/combat-npcs/combat-npc";
import type { Player } from "../../sim/player/player";
import type { Slot } from "../../sim/player/scroll-order";
import type { CombatNpcView, HealerView, ItemView, RunnerView } from "../../ba-sim/core/api";

const FULL_TURN = 360;

export function viewRunner(game: Game, runner: Runner): RunnerView {
  return {
    id: runner.id,
    sighting: runner.id,
    idCertain: true,
    position: copyTile(runner.position),
    destination: copyTile(runner.destination),
    target: runner.target === null ? null : viewItem(runner.target),
    trail: [],
    coreTimer: runner.timers.coreTimer,
    npcInt: runner.timers.npcInt,
    hunting: runner.timers.hunting,
    huntTimer: runner.timers.huntTimer,
    ticksStandingStill: runner.ticksStandingStill,
    hitpoints: runner.hitpoints,
    eggHits: game.cannon.hitsOn(runner),
    dying: runner.dying,
    stunned: runner.stun.holds(game.ticks),
    deathCounted: runner.deathCounted || runner.diedOn !== null,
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
    nextPosition: penanceStep(game, healer.position, nextDestination(game, healer)),
    facing: Math.round(healer.facing) % FULL_TURN,
    hitpoints: healer.hitpoints,
    maxHitpoints: healer.maxHitpoints,
    poisonDamage: healer.poisonDamage,
    nextPoisonHitTick: healer.nextPoisonOn,
    eggHits: game.cannon.hitsOn(healer),
    foodsEaten: healer.foodsEaten,
    spawnedOn: healer.spawnedOn,
    zoneEnteredOn: game.zoneEntries.tickOf(healer),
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

export function viewItem(item: GroundItem): ItemView {
  return { kind: item.kind, tile: copyTile(item.tile) };
}

export function copyTile(t: Tile): Tile {
  return tile(t.x, t.y);
}

/** Returns the view of a fighter or ranger, with players named by their slots, or none for those not on the team. */
export function viewCombatNpc(
  game: Game,
  npc: CombatNpc,
  slotOf: (player: Player | null) => Slot | null,
): CombatNpcView {
  const { kind, id, position, steppedOn, hitpoints, dying, deadOn, stun, hits, spawnedOn, facing } = npc;
  return {
    kind,
    id,
    sighting: id,
    idCertain: true,
    position,
    facing: Math.round(facing) % FULL_TURN,
    moving: steppedOn === game.ticks,
    hitpoints,
    // a player's kill takes effect a tick later, but the empty health bar shows at once
    dying: dying || hitpoints === 0,
    deadOn,
    stunned: stun.holds(game.ticks),
    hitsplats: hits.flatMap(({ amount, tick, by, attackedOn }) => {
      const slot = slotOf(by);
      return slot === null || attackedOn === undefined
        ? []
        : [{ damage: amount, landedOn: tick, by: slot, attackedOn }];
    }),
    spawnedOn,
  };
}
