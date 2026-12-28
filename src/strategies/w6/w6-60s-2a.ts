import { attackerScript, tile, type CombatNpcView, type AttackerApi, type ScriptSteps, type Tile } from "ba-sim";
import {
  attackOnce,
  bowFor,
  bowFromSpot,
  clawsBefore,
  darkBowLast,
  fightCombatNpcs,
  takeArrows,
} from "ba-sim/utils/attacker";
import { chebyshev, sameTile, TICK } from "ba-sim/utils/basics";
import { clickLandsInStall, shootAtTheCannon } from "ba-sim/utils/cannon";
import { runUpWest } from "ba-sim/utils/movement";
import { combatCleared, livingSpawnedFrom, spawnedAt } from "ba-sim/utils/penance";
import { EAST_LAUNCHER, EAST_OF_TRAP, RUN_UP_WEST_START, SAFE_ZONE, SECOND_FAR_WEST } from "ba-sim/tiles";
import { WEAPON_RANGES } from "ba-sim/mechanics";

// by the ranger spawn, out of healer los
const RANGER_SIDE = tile(23, 45);
// just outside healer los, can dark bow the ranger spawn from here
const DARK_BOW_TILE = tile(26, 37);
// start of the main's path to the block
const ROUTE_START = tile(38, 36);
const SPECCED_SPAWNS = [30.0, 36.0];
const LEAVE_THE_RANGERS = 37.8;
// if a ranger is still up at 37.8, you have until now to finish it and still make the dark bow tile
const LATEST_LEAVE = 39.6;
// last ranger spawns at 42.0 unless too many are alive
const LAST_RANGER_SPAWN = 42.0;

const isSpecced = (npc: CombatNpcView) => npc.kind === "ranger" && SPECCED_SPAWNS.some((at) => spawnedAt(npc, at));

const rangerAlive = (a: AttackerApi) => a.game.combatNpcs.some(({ kind, dying }) => kind === "ranger" && !dying);

/**
 * Grab arrows, kill rangers from the west, venator if it bounces. Claw spec 30s and 36s rangers.
 * Leave at 37.8 to dark bow the 42s ranger, then hold the tile beside the healer's block. If it lived, wait at (36,31),
 * dark bow it again and shoot from the east cannon.
 */
export default attackerScript({
  id: "w6-60s-2a",
  name: "60s 2a",
  role: "attacker",
  waves: [6],
  formats: ["DuoAtt"],
  *run(a) {
    a.keepCalling();
    yield* takeArrows(a, RUN_UP_WEST_START);
    yield* runUpWest(a, RANGER_SIDE);
    yield* fightCombatNpcs(a, {
      prefer: "ranger",
      loadout: (npc) => (isSpecced(npc) ? "claws" : bowFor(a, npc)),
      spec: isSpecced,
      ready: clawsBefore(a, SPECCED_SPAWNS),
      kiteTo: SECOND_FAR_WEST,
      done: () => (a.time >= LEAVE_THE_RANGERS && !rangerAlive(a)) || a.time >= LATEST_LEAVE,
    });
    yield* a.startWalking(DARK_BOW_TILE);
    yield* darkBowLast(a, "ranger", LAST_RANGER_SPAWN);
    yield* a.startWalking(ROUTE_START);
    if (yield* lastRangerLived(a)) {
      yield* finishLeftovers(a, SAFE_ZONE);
      yield* shootFromTheCannon(a);
    } else {
      yield* holdBesideTheBlock(a);
    }
  },
});

// dark bow fires 2 arrows, the second lands well within this many ticks from the dark bow tile
const DARK_BOW_LANDING_TICKS = 6;
const DARK_BOW_ARROWS = 2;

// wait for dark bow arrows to land, returns whether the 42s ranger lived
function* lastRangerLived(a: AttackerApi): ScriptSteps<boolean> {
  const shotOn = a.tick;
  const landed = () =>
    (lastRanger(a)?.hitsplats ?? []).filter(({ by, attackedOn }) => by === a.me.slot && attackedOn >= shotOn - 1)
      .length;
  yield* a.waitUntil(
    () => lastRanger(a) === undefined || landed() >= DARK_BOW_ARROWS || a.tick >= shotOn + DARK_BOW_LANDING_TICKS,
  );
  return lastRanger(a) !== undefined;
}

function lastRanger(a: AttackerApi): CombatNpcView | undefined {
  return livingSpawnedFrom(a, "ranger", LAST_RANGER_SPAWN);
}

// 1 short of max range, so a ranger stepping away can't pull you off the tile
const SAFE_DARK_BOW_RANGE = WEAPON_RANGES["dark-bow"] - 1;
// 48s is about to spawn and pick a target, don't click anything that might move you
const QUIET_FROM = 47.4;
const QUIET_UNTIL = 48.6;

// If the 42s ranger lives, it follows you. Wait on a hidden tile off the cannon platform and dark bow it once it's in
// range. Same for anything else left over, from the cannon's safe zone.
// Walk back after each shot so you don't chase. Don't shoot as the 48s spawns, it could see you leave the tile.
function* finishLeftovers(a: AttackerApi, spot: Tile): ScriptSteps {
  // 42s ranger first, then anything else in range
  const inRange = () =>
    [lastRanger(a), ...a.game.combatNpcs].find(
      (npc) => npc !== undefined && !npc.dying && chebyshev(npc.position, a.me.position) <= SAFE_DARK_BOW_RANGE,
    );
  const quiet = () => a.time >= QUIET_FROM - TICK / 2 && a.time <= QUIET_UNTIL + TICK / 2;
  const leftover = () => (sameTile(spot, SAFE_ZONE) && lastRanger(a) !== undefined) || inRange() !== undefined;
  // walking over the tile doesn't count, must stop on it
  if (!sameTile(a.me.position, spot) || a.me.destination !== null) {
    yield* a.startWalking(spot);
  }
  while (leftover() && !clickLandsInStall(a)) {
    const target = inRange();
    if (sameTile(a.me.position, spot) && target !== undefined && !quiet()) {
      yield* attackOnce(a, target, { loadout: "dark-bow" });
      yield* a.startWalking(spot);
    } else {
      yield* a.wait();
    }
  }
}

// sw of the east launcher, out of healer spawn los. must be here before the 48s spawns
const CANNON_SAFE_ZONE = tile(39, 32);
// runners from the 54.0 multi are dying, so the cannon targets a stray from here
const STACK_DIES = 55.8;

// stay in the cannon's safe zone, finish anything that followed the team east, shoot during a stall and on a "shoot
// runner" call
function* shootFromTheCannon(a: AttackerApi): ScriptSteps {
  yield* a.startWalking(CANNON_SAFE_ZONE);
  yield* a.waitUntil(() => sameTile(a.me.position, CANNON_SAFE_ZONE) || clickLandsInStall(a));
  yield* finishLeftovers(a, CANNON_SAFE_ZONE);
  yield* a.send(a.clicks.openLauncher(EAST_LAUNCHER));
  yield* shootAtTheCannon(a, EAST_LAUNCHER, { healerShots: 0, stackDies: STACK_DIES, stack: EAST_OF_TRAP });
  // anything still alive holds up the wave, finish it after the stall
  yield* fightCombatNpcs(a, { done: () => combatCleared(a) });
}

const LOOKOUT = tile(46, 36);
// hold this no matter who the 48s targets
const BESIDE_BLOCK = tile(46, 38);

// take the main's path to the block, hold the tile beside it, bow anything left nearby
function* holdBesideTheBlock(a: AttackerApi): ScriptSteps {
  yield* a.walkTo(ROUTE_START);
  yield* a.walkTo(LOOKOUT);
  yield* a.walkTo(BESIDE_BLOCK);
  while (a.game.combatNpcs.some(({ dying }) => !dying)) {
    if (!(yield* bowFromSpot(a, BESIDE_BLOCK))) {
      yield* a.wait();
    }
  }
  // 42s ranger can live through the dark bow without you seeing it
  yield* fightCombatNpcs(a, { done: () => combatCleared(a) });
}
