import { attackerScript, tile, type CombatNpcView, type AttackerApi, type ScriptSteps, type Tile } from "ba-sim";
import {
  attackOnce,
  BOW_RANGE,
  bowFor,
  fightCombatNpcs,
  fightWestThenDarkBow,
  type WestFight,
} from "ba-sim/utils/attacker";
import { TICK, chebyshev, stopWhen } from "ba-sim/utils/basics";
import {
  type CannonPlan,
  clickInKnownStall,
  keepsLastEgg,
  shootAtTheCannon,
  shotsAtHealer,
  EAST_SIDE_CANNON,
  shootLeftovers,
} from "ba-sim/utils/cannon";
import {
  combatCleared,
  hideForSpawn,
  livingSpawnedFrom,
  ownHitsKill,
  spawnedFrom,
  spawnHideDue,
} from "ba-sim/utils/penance";
import { redsCalledFor, xSevenCalledCapeClick } from "ba-sim/presets";
import { EAST_LAUNCHER, NORTH_OF_TRAP } from "ba-sim/tiles";

const FIGHT: WestFight = {
  kind: "ranger",
  home: tile(16, 45),
  specs: [30.0, 36.0],
  // the last ranger, hit from just out of the spawn's sight
  lastSpawn: 42.0,
  darkBowTile: tile(26, 37),
  leaveForDarkBow: 37.8,
  latestLeave: 39.6,
};
// south-west of the cannon, out of the 42s and 48s healers' sight
const SAFE_ZONE = tile(36, 31);
const FORTY_TWO = 5;
const FORTY_EIGHT_SPAWN = 48.0;

// Returns whether the 42s ranger is dead, or dies to the hits in flight, by the XP drop a tick after the shot
function* rangerDown(a: AttackerApi): ScriptSteps<boolean> {
  yield* a.wait();
  const ranger = livingSpawnedFrom(a, "ranger", FIGHT.lastSpawn);
  return ranger === undefined || ownHitsKill(a, ranger);
}

// The next spawn check that brings out a healer, which mustn't see the 2nd attacker on its tick. Between checks the
// player may step into the spawn's sight.
function spawnHideAt(a: AttackerApi): number | null {
  const spawning = a.game.healersOut < a.game.healersTotal;
  return spawning && spawnHideDue(a, a.game.nextSpawnCheck * TICK, SAFE_ZONE) ? a.game.nextSpawnCheck * TICK : null;
}

// Dark bows a surviving 42s ranger again from the safe zone once the 48s is out, even if the shot steps into the
// spawn's sight. Returns whether it's down.
function* darkBowAgain(a: AttackerApi): ScriptSteps<boolean> {
  yield* a.walkTo(SAFE_ZONE);
  yield* a.waitUntilTime(FORTY_EIGHT_SPAWN);
  const ranger = livingSpawnedFrom(a, "ranger", FIGHT.lastSpawn);
  if (ranger !== undefined) {
    yield* attackOnce(a, ranger, { loadout: "dark-bow" });
  }
  return yield* rangerDown(a);
}

function left(a: AttackerApi, npc: CombatNpcView): boolean {
  return !npc.dying && !ownHitsKill(a, npc);
}

function lastFighter(npc: CombatNpcView): boolean {
  return npc.kind === "fighter" && spawnedFrom(npc, FIGHT.lastSpawn);
}

// A fighter or ranger the 2nd attacker cleans up from the cannon: one in sight of the tile, or after its reds, one not
// targeting the main
function cleanupTarget(a: AttackerApi, spot: Tile, redsLeft: boolean): CombatNpcView | undefined {
  const [main] = a.game.players("attacker").filter(({ slot }) => slot !== a.me.slot);
  const inSight = (npc: CombatNpcView) =>
    chebyshev(npc.position, spot) <= BOW_RANGE && a.game.lineOfSight(spot, npc.position);
  const living = a.game.combatNpcs.filter((npc) => left(a, npc));
  return living.find(inSight) ?? (redsLeft ? undefined : living.find(({ target }) => target !== main?.slot));
}

/**
 * Shoots the called reds at the 42s before the stall, and bows fighters and rangers in sight from the launcher's tile
 * between them. After the reds, it goes after one left that isn't on the main. Returns the reds shot.
 */
function* beforeStall(a: AttackerApi, plan: CannonPlan): ScriptSteps<number> {
  const spot = a.me.position;
  let shot = 0;
  while (!clickInKnownStall(a, plan) && a.game.healers.some(({ dying }) => !dying)) {
    const redsLeft = shot < plan.healerShots;
    const npc = cleanupTarget(a, spot, redsLeft);
    if (redsLeft && plan.holdFire?.() === false && !keepsLastEgg(a, "red")) {
      yield* a.shoot(EAST_LAUNCHER, "red", "healer");
      shot++;
    } else if (npc !== undefined && a.me.attackReadyOn <= a.tick + 1) {
      yield* stopWhen(() => clickInKnownStall(a, plan), attackOnce(a, npc, { loadout: "bow" }));
      yield* a.send(a.clicks.openLauncher(EAST_LAUNCHER));
    } else if (!a.me.launcherOpen) {
      yield* a.send(a.clicks.openLauncher(EAST_LAUNCHER));
      yield* a.waitUntil(() => a.me.launcherOpen || a.me.idle);
    } else {
      yield* a.wait();
    }
  }
  return shot;
}

// Chases the fighters and rangers left besides the 42s fighter, which is the main's, and hides on the safe zone out of
// the healer spawn's sight for its checks
function* cleanUp(a: AttackerApi): ScriptSteps {
  const others = () => a.game.combatNpcs.some((npc) => left(a, npc) && !lastFighter(npc));
  while (others()) {
    const spawn = spawnHideAt(a);
    if (spawn !== null) {
      yield* hideForSpawn(a, spawn, SAFE_ZONE);
      continue;
    }
    const hide = () => spawnHideAt(a) !== null;
    const fight = fightCombatNpcs(a, { loadout: (npc) => bowFor(a, npc), done: () => !others() || hide() });
    if (!(yield* stopWhen(hide, fight)) && others() && !hide()) {
      yield* a.wait();
    }
  }
}

/**
 * Wave 7 X. Takes arrows and runs up the west side, killing rangers out of the healers' sight in the first call. Claw
 * specs the 30s and 36s rangers and dark bows the 42s ranger, then goes straight to the east cannon. With fighters or
 * rangers left, it goes away from the healers by the safe zone south-west of the cannon and finishes them from there
 * first. Shoots the reds the collector calls before the main's stall, then any during it.
 */
export default attackerScript({
  id: "w7-x-2a",
  name: "X 2a",
  role: "attacker",
  waves: [7],
  formats: ["DuoAtt"],
  *run(a) {
    a.keepCalling();
    yield* fightWestThenDarkBow(a, FIGHT);
    // the 42s fighter is the main's, or the 2nd attacker's from the cannon once its red is off
    const down = (yield* rangerDown(a)) || (yield* darkBowAgain(a));
    if (!down) {
      a.note("the 42s ranger outlived both dark bows");
    }
    yield* cleanUp(a);
    // straight to the launcher once the ranger is down, since the shots have no time to spare
    yield* a.send(a.clicks.openLauncher(EAST_LAUNCHER));
    yield* a.waitUntil(() => a.me.launcherOpen || a.me.idle, Infinity);
    const plan = { ...shotsAtHealer(a, EAST_LAUNCHER, FORTY_TWO), stack: NORTH_OF_TRAP };
    const called = { healerShots: redsCalledFor(a, "2nd attacker"), stallClick: () => xSevenCalledCapeClick(a) };
    const shot = yield* beforeStall(a, { ...plan, ...called });
    yield* shootAtTheCannon(a, EAST_LAUNCHER, { ...plan, ...called, healerShots: called.healerShots - shot });
    // a fighter or ranger the cleanup missed, which the wave can't end with
    yield* fightCombatNpcs(a, { loadout: (npc) => bowFor(a, npc), done: () => combatCleared(a) });
    yield* shootLeftovers(a, EAST_SIDE_CANNON);
  },
});
