import {
  chebyshev,
  sameTile,
  teammateScript,
  tile,
  type CombatNpcView,
  type PlayerApi,
  type ScriptSteps,
} from "ba-sim";
import {
  attackOnce,
  bowFor,
  clawsBefore,
  darkBowLast,
  fightCombatNpcs,
  fightOrBringRps,
  rpCalledBy,
  shootHealers,
  spawnedFrom,
  takeArrows,
  type FightPlan,
  type RpLures,
} from "ba-sim/strats";
import { EAST_LAUNCHER } from "ba-sim/tiles";

// west of the ranger spawn, headed for at once, so first call healers don't relure onto the 2a (user)
const RANGER_HOME = tile(17, 44);
// the run-up's turn south, which reaches it soonest without the healer spawn's sight (recording)
const RUN_UP_TURN = tile(26, 25);
const FIRST_CALL_END = 30.6;
// the rangers the 2nd attacker claw specs spawn then (user)
const SPECCED_SPAWNS = [30.0, 36.0];
const LAST_SPAWN = 42.0;
const DARK_BOW_TILE = tile(26, 36);
const LEAVE_FOR_DARK_BOW = 37.8;
const LATEST_LEAVE = 39.6;
const TOWARD_SAFE_ZONE = tile(38, 30);
// south-west of the cannon, out of the 42s and 48s healers' sight (user)
const SAFE_ZONE = tile(36, 31);
// a tile short of the dark bow's 10, so an npc stepping away can't pull the 2nd attacker off the tile
const SAFE_DARK_BOW_RANGE = 9;
// the 2nd attacker shoots reds at the healers from then (recording)
const SHOOT_FROM = 59.4;

// an rp healer that follows the 2nd attacker from then gets brought to the cannon (user)
const RP_LURES: RpLures = { from: 30.0, byTick: Math.round(75.0 / 0.6), until: SHOOT_FROM };

const specced = (npc: CombatNpcView) =>
  npc.kind === "ranger" && SPECCED_SPAWNS.some((at) => spawnedFrom(npc, at) && !spawnedFrom(npc, at + 6));

/**
 * Wave 7 reg. Takes arrows and runs up the west side, killing rangers and helping with fighters, out of the healers'
 * sight in the first call. Claw specs the 30s and 36s rangers and dark bows the 42s ranger, then waits in the safe zone
 * south-west of the cannon, out of the 42s and 48s healers' sight. Finishes any fighter or ranger left from there, then
 * shoots reds at the healers. An rp healer that follows the 2nd attacker from 30.0 gets pulled to the cannon instead,
 * and the main fights the rest (user).
 */
export default teammateScript({
  id: "w7-reg-2a",
  name: "W7 reg 2a",
  role: "attacker",
  waves: [7],
  *run(a) {
    a.keepCalling();
    if (!(yield* fightOrBringRps(a, RP_LURES, (resumed) => fight(a, resumed)))) {
      yield* a.walkTo(TOWARD_SAFE_ZONE);
      yield* a.walkTo(SAFE_ZONE);
    }
    yield* cleanUp(a);
    yield* a.waitUntilTime(SHOOT_FROM);
    yield* shootHealers(a, EAST_LAUNCHER);
  },
});

/**
 * Takes arrows, fights in the first call from the west and after it anywhere, then dark bows the 42s ranger. With the
 * main gone with an rp healer, it fights every fighter and ranger left instead (user).
 */
function* fight(a: PlayerApi, resumed: boolean): ScriptSteps {
  const plan: FightPlan = {
    prefer: "ranger",
    loadout: (npc) => (specced(npc) ? "claws" : bowFor(a, npc)),
    spec: specced,
    specFirst: true,
    ready: clawsBefore(a, SPECCED_SPAWNS),
    home: RANGER_HOME,
  };
  // Only what's in bow range during the first call, walking on toward home between attacks, so the 2nd attacker gets
  // west soon and keeps hitting (user). Combat npcs left alone would wander the arena.
  if (!resumed) {
    yield* takeArrows(a, RUN_UP_TURN);
    yield* a.waitUntilOn(RUN_UP_TURN);
    yield* a.startWalking(RANGER_HOME);
    yield* fightCombatNpcs(a, { ...plan, chase: false, kiteTo: RANGER_HOME, done: () => a.time >= FIRST_CALL_END });
  }
  const rangerAlive = () => a.game.combatNpcs.some(({ kind, dying }) => kind === "ranger" && !dying);
  const alone = () => rpCalledBy(a, "attacker");
  yield* fightCombatNpcs(a, {
    ...plan,
    done: () =>
      alone()
        ? a.game.combatNpcsToSpawn === 0 && a.game.combatNpcs.every(({ dying }) => dying)
        : (a.time >= LEAVE_FOR_DARK_BOW && !rangerAlive()) || a.time >= LATEST_LEAVE,
  });
  if (!alone()) {
    yield* a.send(a.clicks.walk(DARK_BOW_TILE));
    yield* darkBowLast(a, "ranger", LAST_SPAWN);
  }
}

// dark bows any fighter or ranger in range from the safe zone, walking back onto it after each shot, until none is left
// or the cannon is due
function* cleanUp(a: PlayerApi): ScriptSteps {
  const inRange = () =>
    a.game.combatNpcs.find((npc) => !npc.dying && chebyshev(npc.position, a.me.position) <= SAFE_DARK_BOW_RANGE);
  const left = () => a.game.combatNpcs.some(({ dying }) => !dying);
  while (left() && a.time < SHOOT_FROM) {
    const target = inRange();
    if (target !== undefined && sameTile(a.me.position, SAFE_ZONE)) {
      yield* attackOnce(a, target, { loadout: "dark-bow" });
      yield* a.send(a.clicks.walk(SAFE_ZONE));
    } else {
      yield* a.wait();
    }
  }
}
