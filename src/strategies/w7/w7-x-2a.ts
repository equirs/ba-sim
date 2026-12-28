import { attackerScript, tile, type CombatNpcView, type AttackerApi, type ScriptSteps, type Tile } from "ba-sim";
import { attackOnce, bowFor, fightCombatNpcs, fightWestThenDarkBow, type WestFight } from "ba-sim/utils/attacker";
import { TICK, chebyshev, eachTick, stopWhen } from "ba-sim/utils/basics";
import { holdRpLures } from "ba-sim/utils/calls";
import {
  type CannonPlan,
  clickInKnownStall,
  keepsLastEgg,
  shootAtTheCannon,
  shotsAtHealer,
  EAST_SIDE_CANNON,
  shootLeftovers,
} from "ba-sim/utils/cannon";
import { WEAPON_RANGES } from "ba-sim/mechanics";
import {
  combatCleared,
  hideForSpawn,
  livingSpawnedFrom,
  ownHitsKill,
  spawnedFrom,
  spawnHideDue,
  targetSlot,
} from "ba-sim/utils/penance";
import { callXSevenWestRp, redsCalledFor, xSevenCalledCapeClick } from "ba-sim/presets";
import { EAST_LAUNCHER, NORTH_OF_TRAP, SAFE_ZONE } from "ba-sim/tiles";

const FIGHT: WestFight = {
  kind: "ranger",
  home: tile(16, 45),
  specs: [30.0, 36.0],
  // last ranger, hit it from just outside healer spawn los
  lastSpawn: 42.0,
  darkBowTile: tile(26, 37),
  leaveForDarkBow: 37.8,
  latestLeave: 39.6,
};
const FORTY_TWO = 5;

/**
 * Grab arrows, run up west side, kill rangers. Claw spec 30s and 36s rangers, dark bow the 42s, then straight to the
 * east cannon.
 * If anything is left, finish it from the safe zone sw of cannon first. Shoot the reds coll calls before main's stall,
 * then any during it.
 */
export default attackerScript({
  id: "w7-x-2a",
  name: "X 2a",
  role: "attacker",
  waves: [7],
  formats: ["DuoAtt"],
  *run(a) {
    a.keepCalling();
    // keep the 24s lured if it follows you, so it can come back to the cannon for its rp
    const fight = holdRpLures(a, fightWestThenDarkBow(a, FIGHT), (at) => a.game.healerSpawnCanSee(at));
    yield* eachTick(callXSevenWestRp(a), fight);
    // 42s fighter is the main's, or yours from the cannon once your red is out
    const down = (yield* rangerDown(a)) || (yield* darkBowAgain(a));
    if (!down) {
      a.note("the 42s ranger outlived both dark bows");
    }
    yield* cleanUpToTheLauncher(a);
    const plan = { ...shotsAtHealer(a, EAST_LAUNCHER, FORTY_TWO), stack: NORTH_OF_TRAP };
    const called = { healerShots: redsCalledFor(a, "2nd attacker"), stallClick: () => xSevenCalledCapeClick(a) };
    const shot = yield* beforeStall(a, { ...plan, ...called });
    yield* cleanUpInStall(a);
    yield* shootAtTheCannon(a, EAST_LAUNCHER, { ...plan, ...called, healerShots: called.healerShots - shot });
    // anything you missed, wave can't end with it alive
    yield* fightCombatNpcs(a, { loadout: (npc) => bowFor(a, npc), done: () => combatCleared(a) });
    yield* shootLeftovers(a, EAST_SIDE_CANNON);
  },
});

// whether the 42s ranger is dead or about to be, going by the xp drop a tick after the shot
function* rangerDown(a: AttackerApi): ScriptSteps<boolean> {
  yield* a.wait();
  const ranger = livingSpawnedFrom(a, "ranger", FIGHT.lastSpawn);
  return ranger === undefined || ownHitsKill(a, ranger);
}

const FORTY_EIGHT_SPAWN = 48.0;

// If the 42s ranger lives, dark bow it again from the safe zone once the 48s is out, even if you step into healer spawn
// los. Returns whether it's down.
function* darkBowAgain(a: AttackerApi): ScriptSteps<boolean> {
  yield* a.walkTo(SAFE_ZONE);
  yield* a.waitUntilTime(FORTY_EIGHT_SPAWN);
  const ranger = livingSpawnedFrom(a, "ranger", FIGHT.lastSpawn);
  if (ranger !== undefined) {
    yield* attackOnce(a, ranger, { loadout: "dark-bow" });
  }
  return yield* rangerDown(a);
}

/**
 * Go straight to the launcher once the ranger is down, there's no time to spare. Stop for anything that comes into view
 * on the way, e.g. a fighter that went east.
 */
function* cleanUpToTheLauncher(a: AttackerApi): ScriptSteps {
  do {
    yield* cleanUp(a);
    yield* a.send(a.clicks.openLauncher(EAST_LAUNCHER));
    yield* a.waitUntil(() => a.me.launcherOpen || a.me.idle || hasLeftovers(a), Infinity);
  } while (hasLeftovers(a));
}

// finish what outlived main's second dark bow before you shoot reds, main can't attack during the cape
function* cleanUpInStall(a: AttackerApi): ScriptSteps {
  const done = () => !a.game.combatNpcs.some((npc) => left(a, npc));
  if (done()) {
    return;
  }
  a.note("cleaned up during the stall");
  yield* fightCombatNpcs(a, { loadout: (npc) => bowFor(a, npc), done });
  yield* a.send(a.clicks.openLauncher(EAST_LAUNCHER));
  yield* a.waitUntil(() => a.me.launcherOpen || a.me.idle);
}

// anything left in view. main gets the 42s fighter, unless it's on you
function hasLeftovers(a: AttackerApi): boolean {
  return a.game.combatNpcs.some((npc) => left(a, npc) && (!lastFighter(npc) || targetSlot(a, npc) === a.me.slot));
}

// chase down leftovers, hide on the safe zone when a healer is about to spawn
function* cleanUp(a: AttackerApi): ScriptSteps {
  const others = () => hasLeftovers(a);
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

function left(a: AttackerApi, npc: CombatNpcView): boolean {
  return !npc.dying && !ownHitsKill(a, npc);
}

function lastFighter(npc: CombatNpcView): boolean {
  return npc.kind === "fighter" && spawnedFrom(npc, FIGHT.lastSpawn);
}

// next check that spawns a healer, don't be in its los on that tick. in between it's fine
function spawnHideAt(a: AttackerApi): number | null {
  const spawning = a.game.healersOut < a.game.healersTotal;
  return spawning && spawnHideDue(a, a.game.nextSpawnCheckTick * TICK, SAFE_ZONE)
    ? a.game.nextSpawnCheckTick * TICK
    : null;
}

/**
 * Shoot the called reds at the 42s before the stall, bow anything in sight in between. Once out of reds, go after
 * anything left that isn't on the main.
 * Returns how many reds were shot.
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

// what to clean up from the cannon: anything in sight, or once you're out of reds, anything not on the main
function cleanupTarget(a: AttackerApi, spot: Tile, redsLeft: boolean): CombatNpcView | undefined {
  const [main] = a.game.players("attacker").filter(({ slot }) => slot !== a.me.slot);
  const inSight = (npc: CombatNpcView) =>
    chebyshev(npc.position, spot) <= WEAPON_RANGES["3rd-age-bow"] && a.game.lineOfSight(spot, npc.position);
  const living = a.game.combatNpcs.filter((npc) => left(a, npc));
  return (
    living.find(inSight) ??
    (redsLeft ? undefined : living.find((npc) => main === undefined || targetSlot(a, npc) !== main.slot))
  );
}
