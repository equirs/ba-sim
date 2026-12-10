import { teammateScript, TICK, tile, type PlayerApi, type ScriptSteps } from "ba-sim";
import {
  combatCleared,
  attackOnce,
  fightCombatNpcs,
  fightWest,
  livingSpawnedFrom,
  ownHitsKill,
  shootDuringStall,
  shootOnTimes,
  sixtySixReservesBehind,
  switchTo,
  TEN_RUN_UP,
} from "ba-sim/strats";
import { WEST_LAUNCHER } from "ba-sim/tiles";

const FIGHT = { kind: "ranger", home: tile(16, 45), specs: [36.0, 42.0], runUp: TEN_RUN_UP } as const;
const LAST_SPAWN = 42.0;
// on the way north toward the cannon, in bow and then dark bow range of the 42s fighter by its spawn (recording)
const TAG_SPOT = tile(19, 41);
const DARK_BOW_SPOT = tile(19, 37);
// from 52.8 when at the cannon in time, 55.8 or 58.8 when late (user)
const SHOTS = [52.8, 55.8, 58.8, 61.8];

/**
 * Wave 10 X 66s. Runs up the west side and fights rangers out of the healers' sight, claw speccing the 36s and 42s. Tags
 * and dark bows the 42s fighter, cleans up anything left, then shoots reds from the cannon on the team's times (user).
 */
export default teammateScript({
  id: "w10-x-66s-2a",
  name: "W10 X 66s 2a",
  role: "attacker",
  waves: [10],
  *run(a) {
    a.keepCalling();
    yield* fightWest(a, FIGHT, { done: () => rangersDone(a) });
    yield* tagThenDarkBow(a);
    // leaves for the cannon once its arrows in flight kill whatever is left (recording)
    yield* fightCombatNpcs(a, { chase: true, done: () => doomed(a) });
    yield* a.send(a.clicks.openLauncher(WEST_LAUNCHER));
    yield* sixtySixReservesBehind(a) ? shootDuringStall(a, WEST_LAUNCHER) : shootOnTimes(a, WEST_LAUNCHER, SHOTS);
    // anything spawned late still has to die for the wave to end
    yield* fightCombatNpcs(a, { chase: true, done: () => combatCleared(a) });
  },
});

// tags the 42s fighter and dark bows it once the bow is ready, walking north between attacks (recording)
function* tagThenDarkBow(a: PlayerApi): ScriptSteps {
  const fighter = () => livingSpawnedFrom(a, "fighter", LAST_SPAWN);
  yield* a.waitUntil(() => fighter() !== undefined || a.time > LAST_SPAWN + TICK);
  const tagged = fighter();
  if (tagged === undefined) {
    return;
  }
  // walks north-east while the spec's cooldown runs, still in bow range of the spawn
  yield* a.send(...switchTo(a, "bow"), a.clicks.walk(TAG_SPOT));
  yield* a.waitUntil(() => a.ticksToArrive() === 0 || a.me.attackReadyOn <= a.tick + 1);
  const before = a.me.attackReadyOn;
  yield* a.send(a.clicks.attack(tagged));
  yield* a.waitUntil(() => a.me.attackReadyOn !== before);
  yield* a.send(...switchTo(a, "dark-bow"), a.clicks.walk(DARK_BOW_SPOT));
  yield* a.waitUntil(() => a.me.attackReadyOn <= a.tick + 1 || a.ticksToArrive() === 0);
  const left = fighter();
  if (left !== undefined) {
    yield* attackOnce(a, left, { loadout: "dark-bow" });
  }
}

function doomed(a: PlayerApi): boolean {
  const living = a.game.combatNpcs.filter(({ dying }) => !dying);
  return a.game.combatNpcsLeft === a.game.combatNpcs.length && living.every((npc) => ownHitsKill(a, npc));
}

// the 42s ranger's spec in flight kills it, so the 2a turns to the fighter (recording)
function rangersDone(a: PlayerApi): boolean {
  const living = a.game.combatNpcs.filter(({ kind, dying }) => kind === "ranger" && !dying);
  return a.time >= LAST_SPAWN + TICK && living.every((npc) => ownHitsKill(a, npc));
}
