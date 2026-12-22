import { teammateScript, tile, type CombatNpcView } from "ba-sim";
import {
  cleanUpFrom,
  combatCleared,
  fightCombatNpcs,
  fightWest,
  finishingBow,
  holdTheStand,
  shootCapesAndStrayRunner,
  toTheLauncherStand,
  type WestStart,
  EAST_SIDE_CANNON,
  shootLeftovers,
} from "ba-sim/strats";

const FIGHT: WestStart = {
  kind: "ranger",
  home: tile(16, 45),
  // the rangers the 2nd attacker claw specs spawn then (user)
  specs: [30.0, 36.0],
};
// the latest the 2nd attacker fights from the west before heading for the cannon (recording: 54.0)
const LEAVE_WEST = 54.0;
// up the west side and along the north of the cannons (recording)
const TOWARD_SAFE_ZONE = tile(26, 29);
// south-west of the cannon, out of the 30s's, 36s's and 48s's sight and the 66s's spawn range
const SAFE_ZONE = tile(36, 31);
// the 2nd attacker goes to the launcher then (recording: 58.8)
const TO_LAUNCHER = 58.8;
// it holds the stand until the main's cape, which comes 4.8s after the 66s's 66.0 spawn
const HOLD_STAND_UNTIL = 70.8;

/**
 * Wave 9 Standard. Takes arrows and runs up the west side, killing rangers and helping with fighters, out of the
 * healers' sight in the first call. Claw specs the 30s and 36s rangers and cleans up with the bows once the main leaves,
 * dark bowing only the last penance left (user). Then goes to the east launcher without luring healers, leading any
 * lured onto it down the cannon's east side, and shoots reds during the main's cape (user).
 */
export default teammateScript({
  id: "w9-standard-2a",
  name: "Standard 2a",
  role: "attacker",
  waves: [9],
  formats: ["DuoAtt"],
  *run(a) {
    a.keepCalling();
    // the dark bow only finishes the last penance left, the bows clean up the rest (user)
    const loadout = (npc: CombatNpcView) => finishingBow(a, npc);
    yield* fightWest(a, FIGHT, { done: () => combatCleared(a) || a.time >= LEAVE_WEST, loadout });
    yield* a.walkTo(TOWARD_SAFE_ZONE);
    yield* a.walkTo(SAFE_ZONE);
    yield* cleanUpFrom(a, SAFE_ZONE, TO_LAUNCHER);
    // whatever is left gets chased down before the shots, or the wave can't end
    yield* fightCombatNpcs(a, { loadout, done: () => combatCleared(a) });
    yield* toTheLauncherStand(a);
    yield* holdTheStand(a, HOLD_STAND_UNTIL);
    yield* shootCapesAndStrayRunner(a);
    yield* shootLeftovers(a, EAST_SIDE_CANNON);
  },
});
