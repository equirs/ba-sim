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
import { EAST_LAUNCHER, EAST_OF_TRAP, RUN_UP_WEST_START } from "ba-sim/tiles";

// by the ranger spawn, where the rangers come to the attackers out of the healers' sight
const RANGER_SIDE = tile(23, 45);
// just outside the healers' sight, in dark bow range of the ranger spawn
const DARK_BOW_TILE = tile(26, 37);
// south-west of the east launcher, out of the healer spawn's sight, which the 2nd attacker reaches before the 48s spawns
const CANNON_SAFE_ZONE = tile(39, 32);
// off the cannon platform and out of the healer spawn's sight, where the 2nd attacker waits for a 42s ranger that lived
// through the dark bow
const RANGER_WAIT = tile(36, 31);
// the main's way to the block, and the tile beside it the 2nd attacker holds whomever the 48s targets
const ROUTE_START = tile(38, 36);
const LOOKOUT = tile(46, 36);
const BESIDE_BLOCK = tile(46, 38);
// a tile short of the dark bow's 10, so a ranger stepping away can't pull the 2nd attacker off the tile
const SAFE_DARK_BOW_RANGE = 9;
// the 48s's spawn and search, when a click that might move the 2nd attacker waits
const QUIET_FROM = 47.4;
const QUIET_UNTIL = 48.6;
// the dark bow fires two arrows, and the second lands well within this many ticks at the dark bow tile's range
const DARK_BOW_LANDING_TICKS = 6;
const DARK_BOW_ARROWS = 2;
// the defender calls "shoot runner" by its multikill at 54.0, a tick before this
const RUNNER_CALL_BY = 54.6;
const SPECCED_SPAWNS = [30.0, 36.0];
// the arena's west edge, out of the healers' sight, which the rangers follow the 2nd attacker to between bow shots
const WEST_EDGE = tile(16, 45);
const LEAVE_THE_RANGERS = 37.8;
// a ranger left alive at 37.8, e.g. a 36s that lived through its spec, gets finished until this, which still reaches the
// dark bow tile for the 42s ranger
const LATEST_LEAVE = 39.6;
// the last ranger spawns at 42.0, unless too many are alive
const LAST_RANGER_SPAWN = 42.0;

const isSpecced = (npc: CombatNpcView) => npc.kind === "ranger" && SPECCED_SPAWNS.some((at) => spawnedAt(npc, at));

function lastRanger(a: AttackerApi): CombatNpcView | undefined {
  return livingSpawnedFrom(a, "ranger", LAST_RANGER_SPAWN);
}

const rangerAlive = (a: AttackerApi) => a.game.combatNpcs.some(({ kind, dying }) => kind === "ranger" && !dying);

// a 42s ranger that lives through the dark bow follows the 2nd attacker, who waits on a hidden tile off the cannon
// platform and dark bows it from there once it comes in range. From the cannon's safe zone it does the same for any
// other fighter or ranger left near. Each shot ends with a walk back, which stops the attack following the ranger. No
// shot goes off as the 48s spawns, when it could see the 2nd attacker leave the tile
function* finishLeftovers(a: AttackerApi, spot: Tile): ScriptSteps {
  // the 42s ranger first, then any other fighter or ranger in range
  const inRange = () =>
    [lastRanger(a), ...a.game.combatNpcs].find(
      (npc) => npc !== undefined && !npc.dying && chebyshev(npc.position, a.me.position) <= SAFE_DARK_BOW_RANGE,
    );
  const quiet = () => a.time >= QUIET_FROM - TICK / 2 && a.time <= QUIET_UNTIL + TICK / 2;
  const leftover = () => (sameTile(spot, RANGER_WAIT) && lastRanger(a) !== undefined) || inRange() !== undefined;
  // a player passing over the tile on a walk elsewhere has to be stopped on it
  if (!sameTile(a.me.position, spot) || a.me.destination !== null) {
    yield* a.send(a.clicks.walk(spot));
  }
  while (leftover() && !clickLandsInStall(a)) {
    const target = inRange();
    if (sameTile(a.me.position, spot) && target !== undefined && !quiet()) {
      yield* attackOnce(a, target, { loadout: "dark-bow" });
      yield* a.send(a.clicks.walk(spot));
    } else {
      yield* a.wait();
    }
  }
}

// waits for the dark bow's arrows to land, and returns whether the 42s ranger lived through them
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

// follows the main's way to the block and holds the tile beside it, bowing any fighter or ranger left near
function* holdBesideTheBlock(a: AttackerApi): ScriptSteps {
  yield* a.walkTo(ROUTE_START);
  yield* a.walkTo(LOOKOUT);
  yield* a.walkTo(BESIDE_BLOCK);
  while (a.game.combatNpcs.some(({ dying }) => !dying)) {
    if (!(yield* bowFromSpot(a, BESIDE_BLOCK))) {
      yield* a.wait();
    }
  }
  // the 42s ranger can live through the dark bow out of view
  yield* fightCombatNpcs(a, { done: () => combatCleared(a) });
}

// from the cannon's safe zone, finishes any fighter or ranger that followed the team east, then shoots during a stall
// and for a "shoot runner" call
function* shootFromTheCannon(a: AttackerApi): ScriptSteps {
  yield* a.send(a.clicks.walk(CANNON_SAFE_ZONE));
  yield* a.waitUntil(() => sameTile(a.me.position, CANNON_SAFE_ZONE) || clickLandsInStall(a));
  yield* finishLeftovers(a, CANNON_SAFE_ZONE);
  yield* a.send(a.clicks.openLauncher(EAST_LAUNCHER));
  yield* shootAtTheCannon(a, EAST_LAUNCHER, { healerShots: 0, runnerCallBy: RUNNER_CALL_BY, stack: EAST_OF_TRAP });
  // a fighter or ranger still alive holds up the wave, so the 2nd attacker finishes it after the stall
  yield* fightCombatNpcs(a, { done: () => combatCleared(a) });
}

/**
 * Takes arrows and kills rangers in the west, with the venator bow when its arrows can bounce, moving toward the west
 * edge between shots, and claw specs the 30s and 36s rangers. Leaves at 37.8 for a dark bow shot at the 42s ranger from
 * just outside the healers' sight, then takes the main's way to the block and holds the tile beside it. If the 42s
 * ranger lived, waits off the cannon platform at (36,31) and dark bows it again, then shoots from the east cannon.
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
      kiteTo: WEST_EDGE,
      done: () => (a.time >= LEAVE_THE_RANGERS && !rangerAlive(a)) || a.time >= LATEST_LEAVE,
    });
    yield* a.send(a.clicks.walk(DARK_BOW_TILE));
    yield* darkBowLast(a, "ranger", LAST_RANGER_SPAWN);
    yield* a.send(a.clicks.walk(ROUTE_START));
    if (yield* lastRangerLived(a)) {
      yield* finishLeftovers(a, RANGER_WAIT);
      yield* shootFromTheCannon(a);
    } else {
      yield* holdBesideTheBlock(a);
    }
  },
});
