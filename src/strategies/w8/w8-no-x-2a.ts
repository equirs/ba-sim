import { attackerScript, tile } from "ba-sim";
import { bowFor, cleanUpFrom, fightCombatNpcs, fightWestThenDarkBow, type WestFight } from "ba-sim/utils/attacker";
import { shootHealers, EAST_SIDE_CANNON, shootLeftovers } from "ba-sim/utils/cannon";
import { combatCleared } from "ba-sim/utils/penance";
import { EAST_LAUNCHER } from "ba-sim/tiles";

const FIGHT: WestFight = {
  kind: "ranger",
  home: tile(16, 45),
  // the rangers the 2nd attacker claw specs spawn then
  specs: [30.0, 36.0],
  lastSpawn: 48.0,
  // in range of both spawns, where the 42s ranger and fighter die as the main runs off
  darkBowTile: tile(16, 39),
  leaveForDarkBow: 37.8,
  latestLeave: 39.0,
  tagBeforeDarkBow: true,
};
// the latest the 2nd attacker fights from the west before heading for the cannon
const LEAVE_WEST = 50.4;
// up the west side and along the north of the cannons
const TOWARD_SAFE_ZONE = tile(21, 29);
// south-west of the cannon, out of the 30s's and 36s's sight and the 60s's spawn range
const SAFE_ZONE = tile(36, 31);
// the 2nd attacker shoots reds at the healers once the main's cape stalls
const SHOOT_FROM = 61.2;

/**
 * Wave 8 No X. Takes arrows and runs up the west side, killing rangers and helping with fighters, out of the healers'
 * sight in the first call. Claw specs the 30s and 36s rangers, finishes the 42s ranger and fighter, and tags then dark
 * bows the 48s ranger. Then cleans up on its way to the cannon and shoots reds at the healers.
 */
export default attackerScript({
  id: "w8-no-x-2a",
  name: "No X 2a",
  role: "attacker",
  waves: [8],
  formats: ["DuoAtt"],
  *run(a) {
    a.keepCalling();
    yield* fightWestThenDarkBow(a, FIGHT);
    // the 42s and 48s die before the 2nd attacker leaves the west
    yield* fightCombatNpcs(a, {
      loadout: (npc) => bowFor(a, npc),
      chase: false,
      home: FIGHT.darkBowTile,
      kiteTo: FIGHT.darkBowTile,
      done: () => combatCleared(a) || a.time >= LEAVE_WEST,
    });
    yield* a.walkTo(TOWARD_SAFE_ZONE);
    yield* a.walkTo(SAFE_ZONE);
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
