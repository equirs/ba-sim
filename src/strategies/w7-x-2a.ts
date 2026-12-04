import { teammateScript, tile } from "ba-sim";
import {
  bowFor,
  cleanUpFrom,
  combatCleared,
  fightCombatNpcs,
  fightWestThenDarkBow,
  shootAtTheCannon,
  type WestFight,
} from "ba-sim/strats";
import { EAST_LAUNCHER, NORTH_OF_TRAP } from "ba-sim/tiles";

const FIGHT: WestFight = {
  kind: "ranger",
  home: tile(16, 45),
  specs: [30.0, 36.0],
  // the last ranger, hit from x=26 (user)
  lastSpawn: 42.0,
  darkBowTile: tile(26, 36),
  leaveForDarkBow: 37.8,
  latestLeave: 39.6,
};
// along the south of the cannon's west side, which keeps a path a tile off out of the 48s's spawn sight too
const SOUTH_OF_CANNON = tile(32, 30);
const TOWARD_SAFE_ZONE = tile(38, 30);
// south-west of the cannon, out of the 42s and 48s healers' sight (user)
const SAFE_ZONE = tile(36, 31);
// the main's stall starts then, and the 2nd attacker doesn't shoot before it (user)
const STALL_FROM = 57.0;

/**
 * Wave 7 X. Takes arrows and runs up the west side, killing rangers out of the healers' sight in the first call. Claw
 * specs the 30s and 36s rangers and dark bows the 42s ranger, then goes straight to the east cannon, away from the
 * healers by the safe zone south-west of it. Finishes any fighter or ranger left from there, then shoots reds during the
 * main's stall.
 */
export default teammateScript({
  id: "w7-x-2a",
  name: "W7 X 2a",
  role: "attacker",
  waves: [7],
  *run(a) {
    a.keepCalling();
    yield* fightWestThenDarkBow(a, FIGHT);
    yield* a.walkTo(SOUTH_OF_CANNON);
    yield* a.walkTo(TOWARD_SAFE_ZONE);
    yield* a.walkTo(SAFE_ZONE);
    yield* cleanUpFrom(a, SAFE_ZONE, STALL_FROM);
    // whatever is left gets chased down before the shots, or the wave can't end
    yield* fightCombatNpcs(a, {
      loadout: (npc) => bowFor(a, npc),
      done: () => combatCleared(a),
    });
    // at the launcher before the stall, so the first red goes off as it starts (recording)
    yield* a.send(a.clicks.openLauncher(EAST_LAUNCHER));
    yield* a.waitUntil(() => a.me.launcherOpen || a.me.idle, Infinity);
    yield* shootAtTheCannon(a, EAST_LAUNCHER, { healerShots: 0, runnerCallBy: 0, stack: NORTH_OF_TRAP });
  },
});
