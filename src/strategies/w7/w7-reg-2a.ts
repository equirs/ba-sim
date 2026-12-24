import { teammateScript, tile } from "ba-sim";
import { bowFor, cleanUpFrom, fightCombatNpcs, fightWestThenDarkBow, type WestFight } from "ba-sim/utils/attacker";
import { waveTick } from "ba-sim/utils/basics";
import { fightOrBringRps, type RpLures } from "ba-sim/utils/calls";
import { shootHealers, EAST_SIDE_CANNON, shootLeftovers } from "ba-sim/utils/cannon";
import { combatCleared } from "ba-sim/utils/penance";
import { EAST_LAUNCHER } from "ba-sim/tiles";

const FIGHT: WestFight = {
  kind: "ranger",
  home: tile(16, 45),
  // the rangers the 2nd attacker claw specs spawn then
  specs: [30.0, 36.0],
  lastSpawn: 42.0,
  darkBowTile: tile(26, 36),
  leaveForDarkBow: 37.8,
  latestLeave: 39.6,
};
// along the south of the cannon's west side, which keeps a path a tile off out of the 48s's spawn sight too
const SOUTH_OF_CANNON = tile(32, 30);
const TOWARD_SAFE_ZONE = tile(38, 30);
// south-west of the cannon, out of the 42s and 48s healers' sight
const SAFE_ZONE = tile(36, 31);
// the 2nd attacker shoots reds at the healers from then
const SHOOT_FROM = 59.4;

// an rp healer that follows the 2nd attacker from then gets brought to the cannon
const RP_LURES: RpLures = { from: 30.0, byTick: waveTick(75.0), until: SHOOT_FROM };

/**
 * Wave 7 reg. Takes arrows and runs up the west side, killing rangers and helping with fighters, out of the healers'
 * sight in the first call. Claw specs the 30s and 36s rangers and dark bows the 42s ranger, then waits in the safe zone
 * south-west of the cannon, out of the 42s and 48s healers' sight. Finishes any fighter or ranger left, from there
 * while it can, then shoots reds at the healers. An rp healer that follows the 2nd attacker from 30.0 gets pulled to
 * the cannon instead, and the main fights the rest.
 */
export default teammateScript({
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
    // whatever is left gets chased down before the shots, or the wave can't end
    yield* fightCombatNpcs(a, {
      loadout: (npc) => bowFor(a, npc),
      done: () => combatCleared(a),
    });
    yield* a.waitUntilTime(SHOOT_FROM);
    yield* shootHealers(a, EAST_LAUNCHER);
    yield* shootLeftovers(a, EAST_SIDE_CANNON);
  },
});
