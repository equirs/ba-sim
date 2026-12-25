import { attackerScript, tile, type CombatNpcView } from "ba-sim";
import {
  cleanUpAlong,
  cleanUpFrom,
  fightCombatNpcs,
  fightWest,
  finishingBow,
  type WestStart,
} from "ba-sim/utils/attacker";
import { shootCapesAndStrayRunner, EAST_SIDE_CANNON, shootLeftovers } from "ba-sim/utils/cannon";
import { rpCalledBy } from "ba-sim/utils/calls";
import { combatCleared } from "ba-sim/utils/penance";
import { holdTheStand, toTheLauncherStand } from "ba-sim/presets";

const FIGHT: WestStart = {
  kind: "ranger",
  home: tile(16, 45),
  // the rangers the 2nd attacker claw specs spawn then
  specs: [30.0, 36.0],
};
// the latest the 2nd attacker fights from the west before heading for the cannon
const LEAVE_WEST = 54.0;
// down between the cannons and along the south of the east one
const TOWARD_SAFE_ZONE = tile(26, 29);
// south-west of the cannon, out of the 30s's, 36s's and 48s's sight and the 66s's spawn range
const SAFE_ZONE = tile(36, 31);
// the 2nd attacker goes to the launcher then
const TO_LAUNCHER = 58.8;
// it holds the stand until the main's cape, which comes 4.8s after the 66s's 66.0 spawn
const HOLD_STAND_UNTIL = 70.8;

/**
 * Wave 9 Standard. Takes arrows and runs up the west side, killing rangers and helping with fighters, out of the
 * healers' sight in the first call. Claw specs the 30s and 36s rangers and cleans up with the bows once the main
 * leaves, dark bowing the last penance left. Then goes to the east launcher without luring healers, leading any
 * lured onto it down the cannon's east side, and shoots reds during the main's cape.
 */
export default attackerScript({
  id: "w9-standard-2a",
  name: "Standard 2a",
  role: "attacker",
  waves: [9],
  formats: ["DuoAtt"],
  *run(a) {
    a.keepCalling();
    // the dark bow only finishes the last penance left, the bows clean up the rest
    const loadout = (npc: CombatNpcView) => finishingBow(a, npc);
    // with the main gone with an rp, the rest is left to the 2nd attacker
    const leaves = () => a.time >= LEAVE_WEST && !rpCalledBy(a, "attacker");
    yield* fightWest(a, FIGHT, { done: () => combatCleared(a) || leaves(), loadout });
    // clicks on from the corner's row before it stops there
    yield* cleanUpAlong(a, TOWARD_SAFE_ZONE, { past: () => a.me.position.y <= TOWARD_SAFE_ZONE.y });
    yield* cleanUpAlong(a, SAFE_ZONE);
    yield* cleanUpFrom(a, SAFE_ZONE, TO_LAUNCHER);
    // whatever is left gets chased down before the shots, or the wave can't end
    yield* fightCombatNpcs(a, { loadout, done: () => combatCleared(a) });
    yield* toTheLauncherStand(a);
    yield* holdTheStand(a, HOLD_STAND_UNTIL);
    yield* shootCapesAndStrayRunner(a);
    yield* shootLeftovers(a, EAST_SIDE_CANNON);
  },
});
