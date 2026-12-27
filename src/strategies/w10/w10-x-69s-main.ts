import { attackerScript, tile, type AttackerApi } from "ba-sim";
import {
  darkBowLast,
  darkBowWhileWaiting,
  fightWestThenDarkBow,
  inSpawnSightBefore,
  tagSixFirst,
  type WestFight,
} from "ba-sim/utils/attacker";
import { TICK, stopWhen } from "ba-sim/utils/basics";
import { chatCalls } from "ba-sim/utils/calls";
import { TEN_RUN_UP } from "ba-sim/utils/movement";
import { capeToEnd, guaranteedInterface, holdWaveEndCheck } from "ba-sim/utils/wave-end";
import { CANNON_LURE } from "ba-sim/tiles/w10";

const SECOND_CALL = 30.0;
const FIGHT: WestFight = {
  kind: "fighter",
  // beside the 2a on (16,45), not stacked on them
  home: tile(16, 44),
  specs: [30.0, 36.0],
  lastSpawn: 42.0,
  // in healer spawn los, 42s lures on you here
  darkBowTile: tile(24, 39),
  leaveForDarkBow: 36.6,
  latestLeave: 37.8,
  tagBeforeDarkBow: true,
  runUp: TEN_RUN_UP,
  // only main goes in healer spawn los, and not in first call
  offLimits: inSpawnSightBefore(SECOND_CALL),
};
const IN_SIGHT_BY = 40.8;
// cannon ramp, 42s and 48s end up beside the player healer
const AT_THE_CANNON = tile(21, 32);
const TO_THE_CANNON = 48.0;
// woodcutting cape holds the call and reds from 56.4 to 69.0
const CAPE = "woodcutting-cape";
const CAPE_CLICK = 56.4;
const GOAL = 69;
// cooking cape at 56.4 holds to 72.0, or at 60.0 on a spawn for 75.0
const LATE_CAPE = "cooking-cape";
const LATE_CAPE_END = 72;
const LATE_CAPE_CLICK = 60.0;

/**
 * Run up west side, fighters first, out of healer los. Claw spec 30s and 36s fighters, tag the 42s and dark bow it from
 * healer spawn los.
 * Bring the 42s and 48s to the cannon. Woodcutting cape at 56.4 for 69.0, or cooking if healer calls "72+", plus the
 * guaranteed interface for anything later. If there's a 60.0 spawn, cooking cape on 60.0 instead.
 */
export default attackerScript({
  id: "w10-x-69s-main",
  name: "X 69s main",
  role: "attacker",
  waves: [10],
  formats: ["DuoAtt"],
  *run(m) {
    m.keepCalling();
    // 42s lures on someone it can see as it spawns, so step into los no matter what you're fighting
    const outOfSight = () => m.time >= IN_SIGHT_BY && !m.game.healerSpawnCanSee(m.me.position);
    if (yield* stopWhen(outOfSight, fightWestThenDarkBow(m, { ...FIGHT, ...tagSixFirst(m, "fighter") }))) {
      yield* m.walkTo(FIGHT.darkBowTile);
      yield* darkBowLast(m, "fighter", FIGHT.lastSpawn, { tag: true });
    }
    yield* m.send(...m.clicks.wield(CAPE), m.clicks.walk(CANNON_LURE));
    // dark bow anything in reach while waiting on the lure tile
    yield* darkBowWhileWaiting(m, () => m.time >= TO_THE_CANNON);
    yield* m.walkTo(AT_THE_CANNON);
    // if a spawn is missing at 42, 48 or 54, the last one comes at 60.0, stalling over that check would delay it
    yield* m.waitUntilTime(CAPE_CLICK - TICK);
    if (m.game.healersOut < m.game.healersTotal) {
      yield* m.send(...m.clicks.wield(LATE_CAPE));
      yield* m.waitUntilTime(LATE_CAPE_CLICK);
      m.note("caped at 60.0 for a 60 spawn");
      yield* capeToEnd(m, ...guaranteedInterface(m));
    } else {
      // use cooking cape if healer calls a later end, e.g. after a late restock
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

// latest end healer called, e.g. 72 for "72+", otherwise the goal
function calledEnd(m: AttackerApi): number {
  return Math.max(GOAL, ...chatCalls(m, /^\d+\+$/).map(({ text }) => Number(text.slice(0, -1))));
}
