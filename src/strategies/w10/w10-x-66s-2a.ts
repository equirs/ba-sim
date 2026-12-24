import { attackerScript, tile, type CombatNpcView, type AttackerApi, type ScriptSteps } from "ba-sim";
import {
  AttackSpots,
  attackOnce,
  fightCombatNpcs,
  fightWest,
  inSpawnSight,
  tagSpawnFirst,
  switchTo,
} from "ba-sim/utils/attacker";
import { TICK } from "ba-sim/utils/basics";
import { shootDuringStall, shootOnTimes, WEST_SIDE_CANNON, shootLeftovers } from "ba-sim/utils/cannon";
import { TEN_RUN_UP } from "ba-sim/utils/movement";
import { combatCleared, livingSpawnedFrom, ownHitsKill } from "ba-sim/utils/penance";
import { sixtySixReservesBehind } from "ba-sim/presets";
import { WEST_LAUNCHER } from "ba-sim/tiles";

// the 6s ranger, which the 2a clicks to tag at 9.0 so it doesn't wander off to a teammate
const SIX_RANGER = { kind: "ranger", spawn: 6.0, at: 9.0 } as const;
// the 2a never enters the healer spawn's sight while healers are still to spawn
const FIGHT = {
  kind: "ranger",
  home: tile(16, 45),
  specs: [36.0, 42.0],
  runUp: TEN_RUN_UP,
  offLimits: inSpawnSight,
} as const;
const LAST_SPAWN = 42.0;
// how long an attack on the 42s fighter waits for it to come in reach
const REACH_WAIT_TICKS = 4;
// on the way north toward the cannon, in bow and then dark bow range of the 42s fighter by its spawn
const TAG_SPOT = tile(19, 41);
const DARK_BOW_SPOT = tile(19, 37);
// from 52.8 when at the cannon in time, 55.8 or 58.8 when late
const SHOTS = [52.8, 55.8, 58.8, 61.8];

/**
 * Wave 10 X 66s. Runs up the west side and fights rangers out of the healers' sight, claw speccing the 36s and 42s.
 * Tags and dark bows the 42s fighter, cleans up anything left, then shoots reds from the cannon on the team's times.
 */
export default attackerScript({
  id: "w10-x-66s-2a",
  name: "X 66s 2a",
  role: "attacker",
  waves: [10],
  formats: ["DuoAtt"],
  *run(a) {
    a.keepCalling();
    yield* fightWest(a, { ...FIGHT, ...tagSpawnFirst(a, SIX_RANGER) }, { done: () => rangersDone(a) });
    yield* tagThenDarkBow(a);
    // leaves for the cannon once its arrows in flight kill whatever is left
    yield* fightCombatNpcs(a, { chase: true, offLimits: inSpawnSight, done: () => doomed(a) });
    yield* a.send(a.clicks.openLauncher(WEST_LAUNCHER));
    yield* sixtySixReservesBehind(a) ? shootDuringStall(a, WEST_LAUNCHER) : shootOnTimes(a, WEST_LAUNCHER, SHOTS);
    // anything spawned late still has to die for the wave to end
    yield* fightCombatNpcs(a, { chase: true, offLimits: inSpawnSight, done: () => combatCleared(a) });
    yield* shootLeftovers(a, WEST_SIDE_CANNON);
  },
});

// Tags the 42s fighter and dark bows it once the bow is ready, walking north between attacks. Each attack waits for the
// fighter to come in reach from the 2a's tile, and one that doesn't is left to the cleanup.
function* tagThenDarkBow(a: AttackerApi): ScriptSteps {
  const spots = new AttackSpots(a, inSpawnSight);
  const fighter = () => livingSpawnedFrom(a, "fighter", LAST_SPAWN);
  yield* a.waitUntil(() => fighter() !== undefined || a.time > LAST_SPAWN + TICK);
  if (fighter() === undefined) {
    return;
  }
  // walks north-east while the spec's cooldown runs, still in bow range of the spawn
  yield* a.send(...switchTo(a, "bow"), a.clicks.walk(TAG_SPOT));
  yield* a.waitUntil(() => a.ticksToArrive() === 0 || a.me.attackReadyOn <= a.tick + 1);
  if (!(yield* attackInReach(a, spots, fighter, "bow"))) {
    return;
  }
  yield* a.send(...switchTo(a, "dark-bow"), a.clicks.walk(DARK_BOW_SPOT));
  yield* a.waitUntil(() => a.me.attackReadyOn <= a.tick + 1 || a.ticksToArrive() === 0);
  yield* attackInReach(a, spots, fighter, "dark-bow");
}

// attacks the fighter once it's in reach from the player's tile, and returns whether it was in time
function* attackInReach(
  a: AttackerApi,
  spots: AttackSpots,
  fighter: () => CombatNpcView | undefined,
  loadout: "bow" | "dark-bow",
): ScriptSteps<boolean> {
  const weapon = loadout === "bow" ? "3rd-age-bow" : "dark-bow";
  const inReach = () => fighter() !== undefined && spots.reachesFromHere(fighter()!, weapon);
  yield* a.waitUntil(() => inReach() || fighter() === undefined, REACH_WAIT_TICKS);
  if (!inReach()) {
    a.note(
      fighter() === undefined
        ? `42s fighter gone before the ${loadout}`
        : `42s fighter out of reach for the ${loadout}`,
    );
    return false;
  }
  yield* attackOnce(a, fighter()!, { loadout, spots });
  return true;
}

function doomed(a: AttackerApi): boolean {
  const living = a.game.combatNpcs.filter(({ dying }) => !dying);
  return a.game.combatNpcsLeft === a.game.combatNpcs.length && living.every((npc) => ownHitsKill(a, npc));
}

// the 42s ranger's spec in flight kills it, so the 2a turns to the fighter
function rangersDone(a: AttackerApi): boolean {
  const living = a.game.combatNpcs.filter(({ kind, dying }) => kind === "ranger" && !dying);
  return a.time >= LAST_SPAWN + TICK && living.every((npc) => ownHitsKill(a, npc));
}
