import { attackerScript, tile, type AttackerApi } from "ba-sim";
import {
  darkBowLast,
  darkBowWhileWaiting,
  fightWestThenDarkBow,
  inSpawnSightBefore,
  tagSpawnFirst,
  type WestFight,
} from "ba-sim/utils/attacker";
import { TICK, stopWhen } from "ba-sim/utils/basics";
import { chatCalls } from "ba-sim/utils/calls";
import { TEN_RUN_UP } from "ba-sim/utils/movement";
import { capeToEnd, guaranteedInterface, holdWaveEndCheck } from "ba-sim/utils/wave-end";

// the 6s fighter, which the main clicks to tag at 9.0 so it doesn't wander off to a teammate
const SIX_FIGHTER = { kind: "fighter", spawn: 6.0, at: 9.0 } as const;
const SECOND_CALL = 30.0;
const FIGHT: WestFight = {
  kind: "fighter",
  // beside the 2a on (16,45), not stacked on it
  home: tile(16, 44),
  specs: [30.0, 36.0],
  lastSpawn: 42.0,
  // in the healer spawn's sight, where the 42s picks the main
  darkBowTile: tile(24, 39),
  leaveForDarkBow: 36.6,
  latestLeave: 37.8,
  tagBeforeDarkBow: true,
  runUp: TEN_RUN_UP,
  // only the main enters the healer spawn's sight, and never in the first call
  offLimits: inSpawnSightBefore(SECOND_CALL),
};
const IN_SIGHT_BY = 40.8;
// in the spawn's sight beside the cannon, where the 42s follows the main
const LURE_TILE = tile(24, 32);
// on the cannon's ramp, where the 42s and 48s settle beside the healer player
const AT_THE_CANNON = tile(21, 32);
const TO_THE_CANNON = 48.0;
// the woodcutting cape's stall from 56.4 holds the call and the reds to 69.0
const CAPE = "woodcutting-cape";
const CAPE_CLICK = 56.4;
const GOAL = 69;
// the cooking cape clicked at 56.4 holds to 72.0, or on a spawn at 60.0 aims for 75.0
const LATE_CAPE = "cooking-cape";
const LATE_CAPE_END = 72;
const LATE_CAPE_CLICK = 60.0;

/**
 * Wave 10 X. Runs up the west side and fights fighters out of the healers' sight, claw speccing the 30s and 36s. Tags
 * the 42s fighter and dark bows it in the spawn's sight, then brings the 42s and 48s to the cannon. Emotes the
 * woodcutting cape at 56.4 for a 69.0 end, or cooking for the healer player's "72+", with the guaranteed interface for
 * a later call. With a spawn still to come at 60.0, it capes cooking on 60.0 instead.
 */
export default attackerScript({
  id: "w10-x-69s-main",
  name: "X 69s main",
  role: "attacker",
  waves: [10],
  formats: ["DuoAtt"],
  *run(m) {
    m.keepCalling();
    // the 42s picks from the players its spawn sees, so the main steps into sight for it whatever it's fighting
    const outOfSight = () => m.time >= IN_SIGHT_BY && !m.game.healerSpawnCanSee(m.me.position);
    if (yield* stopWhen(outOfSight, fightWestThenDarkBow(m, { ...FIGHT, ...tagSpawnFirst(m, SIX_FIGHTER) }))) {
      yield* m.walkTo(FIGHT.darkBowTile);
      yield* darkBowLast(m, "fighter", FIGHT.lastSpawn, { tag: true });
    }
    yield* m.send(...m.clicks.wield(CAPE), m.clicks.walk(LURE_TILE));
    // leftovers in reach of the lure tile take a dark bow shot while the main waits
    yield* darkBowWhileWaiting(m, () => m.time >= TO_THE_CANNON);
    yield* m.walkTo(AT_THE_CANNON);
    // a spawn missing at 42, 48 or 54 means the last comes at 60.0, which a stall over the check would hold back
    yield* m.waitUntilTime(CAPE_CLICK - TICK);
    if (m.game.healersOut < m.game.healersTotal) {
      yield* m.send(...m.clicks.wield(LATE_CAPE));
      yield* m.waitUntilTime(LATE_CAPE_CLICK);
      m.note("caped at 60.0 for a 60 spawn");
      yield* capeToEnd(m, ...guaranteedInterface(m));
    } else {
      // a later end called by the healer player, e.g. after a late restock, takes the longer cooking cape
      const called = calledEnd(m);
      if (called > GOAL) {
        yield* m.send(...m.clicks.wield(LATE_CAPE));
      }
      yield* m.waitUntilTime(CAPE_CLICK);
      yield* capeToEnd(m, ...(called > LATE_CAPE_END ? guaranteedInterface(m) : []));
    }
    yield* holdWaveEndCheck(m);
  },
});

// the latest end the healer player called, e.g. 72 for "72+", or the goal
function calledEnd(m: AttackerApi): number {
  return Math.max(GOAL, ...chatCalls(m, /^\d+\+$/).map(({ text }) => Number(text.slice(0, -1))));
}
