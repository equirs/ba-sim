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
import { combatCleared, expectFood } from "ba-sim/utils/penance";
import { holdTheStand, toTheLauncherStand, W9_STANDARD_FOODS } from "ba-sim/presets";
import { SAFE_ZONE } from "ba-sim/tiles";

const FIGHT: WestStart = {
  kind: "ranger",
  home: tile(16, 45),
  specs: [30.0, 36.0],
};
// must leave the west for the cannon by now
const LEAVE_WEST = 54.0;
// down between the cannons and along the south of the east one
const TOWARD_SAFE_ZONE = tile(26, 29);
// go to the launcher here
const TO_LAUNCHER = 58.8;
// stay on the stand until main capes, 4.8s after the 66s spawns
const HOLD_STAND_UNTIL = 70.8;

/**
 * Grab arrows, run up west side, rangers first. Claw spec 30s and 36s rangers, clean up once main leaves, dark bow the
 * last one.
 * Go to the east launcher without luring healers. If one is on you, lead it down the east side of the cannon. Shoot
 * reds during main's cape.
 */
export default attackerScript({
  id: "w9-standard-2a",
  name: "Standard 2a",
  role: "attacker",
  waves: [9],
  formats: ["DuoAtt"],
  *run(a) {
    expectFood(a, W9_STANDARD_FOODS);
    a.keepCalling();
    // dark bow is only for finishing the last one
    const loadout = (npc: CombatNpcView) => finishingBow(a, npc);
    // if main left with an rp, you have to finish the rest
    const leaves = () => a.time >= LEAVE_WEST && !rpCalledBy(a, "attacker");
    yield* fightWest(a, FIGHT, { done: () => combatCleared(a) || leaves(), loadout });
    // click from the corner's row before you stop there
    yield* cleanUpAlong(a, TOWARD_SAFE_ZONE, { past: () => a.me.position.y <= TOWARD_SAFE_ZONE.y });
    yield* cleanUpAlong(a, SAFE_ZONE);
    yield* cleanUpFrom(a, SAFE_ZONE, TO_LAUNCHER);
    yield* fightCombatNpcs(a, { loadout, done: () => combatCleared(a) });
    yield* toTheLauncherStand(a);
    yield* holdTheStand(a, HOLD_STAND_UNTIL);
    yield* shootCapesAndStrayRunner(a);
    yield* shootLeftovers(a, EAST_SIDE_CANNON);
  },
});
