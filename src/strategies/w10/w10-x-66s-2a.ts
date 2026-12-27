import { attackerScript, tile, type CombatNpcView, type AttackerApi, type ScriptSteps } from "ba-sim";
import {
  AttackSpots,
  attackOnce,
  fightCombatNpcs,
  fightWest,
  inSpawnSight,
  tagSixFirst,
  switchTo,
} from "ba-sim/utils/attacker";
import { TICK } from "ba-sim/utils/basics";
import { shootDuringStall, shootOnTimes, WEST_SIDE_CANNON, shootLeftovers } from "ba-sim/utils/cannon";
import { TEN_RUN_UP } from "ba-sim/utils/movement";
import { combatCleared, livingSpawnedFrom, ownHitsKill } from "ba-sim/utils/penance";
import { sixtySixReservesBehind } from "ba-sim/presets";
import { WEST_LAUNCHER } from "ba-sim/tiles";

// stay out of healer spawn los until all healers are out
const FIGHT = {
  kind: "ranger",
  home: tile(16, 45),
  specs: [36.0, 42.0],
  runUp: TEN_RUN_UP,
  offLimits: inSpawnSight,
} as const;
// from 52.8 if you're at the cannon in time, 55.8 or 58.8 if you're late
const SHOTS = [52.8, 55.8, 58.8, 61.8];

/**
 * Run up west side, rangers first, out of healer los. Claw spec 36s and 42s rangers, tag and dark bow the 42s fighter.
 * Clean up, then shoot reds from the cannon on the team's times.
 */
export default attackerScript({
  id: "w10-x-66s-2a",
  name: "X 66s 2a",
  role: "attacker",
  waves: [10],
  formats: ["DuoAtt"],
  *run(a) {
    a.keepCalling();
    yield* fightWest(a, { ...FIGHT, ...tagSixFirst(a, "ranger") }, { done: () => rangersDone(a) });
    yield* tagThenDarkBow(a);
    // leave for the cannon once the arrows in the air will kill whatever's left
    yield* fightCombatNpcs(a, { chase: true, offLimits: inSpawnSight, done: () => doomed(a) });
    yield* a.send(a.clicks.openLauncher(WEST_LAUNCHER));
    yield* sixtySixReservesBehind(a) ? shootDuringStall(a, WEST_LAUNCHER) : shootOnTimes(a, WEST_LAUNCHER, SHOTS);
    yield* fightCombatNpcs(a, { chase: true, offLimits: inSpawnSight, done: () => combatCleared(a) });
    yield* shootLeftovers(a, WEST_SIDE_CANNON);
  },
});

const LAST_SPAWN = 42.0;

// spec in the air will kill the 42s ranger, so move on to the fighter
function rangersDone(a: AttackerApi): boolean {
  const living = a.game.combatNpcs.filter(({ kind, dying }) => kind === "ranger" && !dying);
  return a.time >= LAST_SPAWN + TICK && living.every((npc) => ownHitsKill(a, npc));
}

// on the way north to the cannon, in bow and then dark bow range of the 42s fighter
const TAG_SPOT = tile(19, 41);
const DARK_BOW_SPOT = tile(19, 37);

// Tag the 42s fighter, dark bow it once you can attack again, walk north in between. Wait for it to come in range each
// time, if it doesn't, get it in the cleanup.
function* tagThenDarkBow(a: AttackerApi): ScriptSteps {
  const spots = new AttackSpots(a, inSpawnSight);
  const fighter = () => livingSpawnedFrom(a, "fighter", LAST_SPAWN);
  yield* a.waitUntil(() => fighter() !== undefined || a.time > LAST_SPAWN + TICK);
  if (fighter() === undefined) {
    return;
  }
  // walk northeast during the spec's cooldown, still in bow range of the spawn
  yield* a.send(...switchTo(a, "bow"), a.clicks.walk(TAG_SPOT));
  yield* a.waitUntil(() => a.ticksToArrive() === 0 || a.me.attackReadyOn <= a.tick + 1);
  if (!(yield* attackInReach(a, spots, fighter, "bow"))) {
    return;
  }
  yield* a.send(...switchTo(a, "dark-bow"), a.clicks.walk(DARK_BOW_SPOT));
  yield* a.waitUntil(() => a.me.attackReadyOn <= a.tick + 1 || a.ticksToArrive() === 0);
  yield* attackInReach(a, spots, fighter, "dark-bow");
}

// how long to wait for the 42s fighter to come in range
const REACH_WAIT_TICKS = 4;

// attack once it's in range from where you're standing, returns whether it was in time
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
