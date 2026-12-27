import { attackerScript, tile } from "ba-sim";
import { bowFor, cleanUpFrom, fightCombatNpcs, fightWestThenDarkBow, type WestFight } from "ba-sim/utils/attacker";
import { waveTick } from "ba-sim/utils/basics";
import { fightOrBringRps, type RpLures } from "ba-sim/utils/calls";
import { shootHealers, EAST_SIDE_CANNON, shootLeftovers } from "ba-sim/utils/cannon";
import { combatCleared } from "ba-sim/utils/penance";
import { EAST_LAUNCHER, SAFE_ZONE } from "ba-sim/tiles";

const FIGHT: WestFight = {
  kind: "ranger",
  home: tile(16, 45),
  specs: [30.0, 36.0],
  lastSpawn: 42.0,
  darkBowTile: tile(26, 36),
  leaveForDarkBow: 37.8,
  latestLeave: 39.6,
};
// south of the cannon's west side, the path here also stays out of the 48s spawn's los
const SOUTH_OF_CANNON = tile(32, 30);
const TOWARD_SAFE_ZONE = tile(38, 30);
// shoot reds at healers from here
const SHOOT_FROM = 59.4;

const RP_LURES: RpLures = { from: 30.0, byTick: waveTick(75.0), until: SHOOT_FROM };

/**
 * Grab arrows, run up west side, rangers first. Claw spec 30s and 36s rangers, dark bow the 42s.
 * Wait in the safe zone sw of cannon, finish any leftovers from there, then shoot reds at healers.
 * If an rp healer follows you from 30.0, pull it to the cannon and let main handle the rest.
 */
export default attackerScript({
  id: "w7-reg-2a",
  name: "Reg 2a",
  role: "attacker",
  waves: [7],
  formats: ["DuoAtt"],
  *run(a) {
    a.keepCalling();
    if (!(yield* fightOrBringRps(a, RP_LURES, (resumed) => fightWestThenDarkBow(a, FIGHT, resumed)))) {
      yield* a.walkTo(SOUTH_OF_CANNON);
      yield* a.walkTo(TOWARD_SAFE_ZONE);
      yield* a.walkTo(SAFE_ZONE);
    }
    yield* cleanUpFrom(a, SAFE_ZONE, SHOOT_FROM);
    yield* fightCombatNpcs(a, {
      loadout: (npc) => bowFor(a, npc),
      done: () => combatCleared(a),
    });
    yield* a.waitUntilTime(SHOOT_FROM);
    yield* shootHealers(a, EAST_LAUNCHER);
    yield* shootLeftovers(a, EAST_SIDE_CANNON);
  },
});
