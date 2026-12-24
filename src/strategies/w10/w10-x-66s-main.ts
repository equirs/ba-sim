import { attackerScript, tile, type AttackerApi, type ScriptSteps } from "ba-sim";
import {
  darkBowLast,
  darkBowWhileWaiting,
  fightWestThenDarkBow,
  inSpawnSightBefore,
  tagSpawnFirst,
  type WestFight,
} from "ba-sim/utils/attacker";
import { chebyshev, sameTile, TICK, stopWhen } from "ba-sim/utils/basics";
import { heardChat, lastTypedTime } from "ba-sim/utils/calls";
import { TEN_RUN_UP } from "ba-sim/utils/movement";
import { capeToEnd, guaranteedInterface, holdWaveEndCheck } from "ba-sim/utils/wave-end";

// the 6s fighter, which the main clicks to tag at 9.0 so it doesn't wander off to a teammate
const SIX_FIGHTER = { kind: "fighter", spawn: 6.0, at: 9.0 } as const;
const SECOND_CALL = 30.0;
const FIGHT: WestFight = {
  kind: "fighter",
  // beside the 2a on (16,45), not stacked on it
  home: tile(16, 44),
  specs: [30.0],
  lastSpawn: 36.0,
  // in the healer spawn's sight, where the 36s picks the main
  darkBowTile: tile(24, 40),
  leaveForDarkBow: 33.0,
  latestLeave: 34.2,
  lastBow: "msb",
  runUp: TEN_RUN_UP,
  // only the main enters the healer spawn's sight, and never in the first call
  offLimits: inSpawnSightBefore(SECOND_CALL),
};
const IN_SIGHT_BY = 34.8;
const THIRTY_SIX = 5;
const FORTY_TWO = 6;
const FORTY_TWO_OUT = 42.0;
// friends chat calls for a reserve that missed its spawn, so the team plays for 69.0
const NO_THIRTY_SIX = "no 36";
const NO_FORTY_TWO = "no 42";
// in the spawn's sight beside the cannon, where the 42s follows the main too
const LURE_TILE = tile(24, 32);
// on the cannon's ramp, where the 36s pockets on (23,31), then one south so the 42s settles on (24,32)
const RAMP = tile(21, 31);
const POCKET = tile(23, 31);
const RAMP_SOUTH = tile(21, 32);
const POCKETED_BY = 45.6;
const THIRTY_SIX_NEAR = 3;
// the cooking cape's stall from 51.0 holds to 66.0
const CAPE = "cooking-cape";
const CAPE_CLICK = 50.4;
const GOAL = 66;
// with the reserves at 42, 48 and 54, the X 69s ending: woodcutting at 56.4 for 69.0
const LATE_CAPE = "woodcutting-cape";
const LATE_CAPE_CLICK = 56.4;
const SIXTY_CAPE_CLICK = 60.0;

/**
 * Wave 10 X 66s. Runs up the west side and fights fighters out of the healers' sight, claw speccing the 30s and magic
 * shortbow speccing the 36s from the spawn's sight. Brings the 36s and 42s healers to the cannon, pocketing the 36s on
 * (23,31), and capes cooking at 50.4 for 66.0. It calls a missing 36s or 42s and ends like X 69s then.
 */
export default attackerScript({
  id: "w10-x-66s-main",
  name: "X 66s main",
  role: "attacker",
  waves: [10],
  formats: ["DuoAtt"],
  *run(m) {
    m.keepCalling();
    // the 36s picks from the players its spawn sees, so the main steps into sight for it whatever it's fighting
    const outOfSight = () => m.time >= IN_SIGHT_BY && !m.game.healerSpawnCanSee(m.me.position);
    if (yield* stopWhen(outOfSight, fightWestThenDarkBow(m, { ...FIGHT, ...tagSpawnFirst(m, SIX_FIGHTER) }))) {
      yield* m.walkTo(FIGHT.darkBowTile);
      yield* darkBowLast(m, "fighter", FIGHT.lastSpawn, { bow: "msb" });
    }
    yield* m.send(...m.clicks.wield(CAPE), m.clicks.walk(LURE_TILE));
    // leftovers in reach of the lure tile take a dark bow shot while the main waits
    yield* darkBowWhileWaiting(m, () => m.time >= 36.6);
    if (m.game.healersOut < THIRTY_SIX) {
      callMissing(m, NO_THIRTY_SIX);
      yield* lateEnding(m);
      return;
    }
    // the 42s picks a tick after it spawns, and a late one has to go without the main before the 36s comes beside
    const noFortyTwoYet = () => m.time >= FORTY_TWO_OUT - TICK / 2 && m.game.healersOut < FORTY_TWO;
    yield* darkBowWhileWaiting(
      m,
      () => m.game.healer(FORTY_TWO)?.target != null || thirtySixNear(m) || noFortyTwoYet(),
    );
    yield* m.startWalking(RAMP);
    // with no 42s, the main brings only the 36s and the defender lures the 48s and 54s
    yield* m.waitUntilTime(FORTY_TWO_OUT);
    const noFortyTwo = m.game.healersOut < FORTY_TWO;
    if (noFortyTwo) {
      callMissing(m, NO_FORTY_TWO);
    }
    yield* m.walkTo(RAMP);
    yield* m.waitUntil(() => pocketed(m) || m.time >= POCKETED_BY - TICK / 2);
    yield* m.walkTo(RAMP_SOUTH);
    if (noFortyTwo) {
      yield* lateCape(m);
      return;
    }
    yield* m.waitUntilTime(CAPE_CLICK);
    // a reserve still to come would be held back by the stall, so the cape waits for it
    yield* m.waitUntil(() => m.game.healersOut === m.game.healersTotal, Infinity);
    // the healer player's later end after a late restock takes the guaranteed interface
    const later = (lastTypedTime(m, "healer") ?? 0) > GOAL;
    yield* capeToEnd(m, ...(later ? guaranteedInterface(m) : []));
    yield* holdWaveEndCheck(m);
  },
});

// the main wasn't watching the spawn before the 36s, so the call isn't always made for them
function callMissing(m: AttackerApi, call: string): void {
  if (!heardChat(m, call)) {
    m.chat(call);
  }
}

function thirtySixNear(m: AttackerApi): boolean {
  const healer = m.game.healer(THIRTY_SIX);
  return healer !== undefined && chebyshev(healer.position, m.me.position) <= THIRTY_SIX_NEAR;
}

function pocketed(m: AttackerApi): boolean {
  const healer = m.game.healer(THIRTY_SIX);
  return healer === undefined || healer.dying || sameTile(healer.position, POCKET);
}

// lures the 42s and 48s from the cannon and ends like X 69s
function* lateEnding(m: AttackerApi): ScriptSteps {
  m.note("first reserve late");
  yield* m.waitUntilTime(48.0);
  yield* m.walkTo(RAMP_SOUTH);
  yield* lateCape(m);
}

// capes woodcutting at 56.4 for 69.0, or cooking at 60.0 for a 60 spawn, like X 69s
function* lateCape(m: AttackerApi): ScriptSteps {
  yield* m.waitUntilTime(LATE_CAPE_CLICK - TICK);
  if (m.game.healersOut < m.game.healersTotal) {
    yield* m.waitUntilTime(SIXTY_CAPE_CLICK);
    yield* capeToEnd(m, ...guaranteedInterface(m));
  } else {
    yield* m.send(...m.clicks.wield(LATE_CAPE));
    yield* m.waitUntilTime(LATE_CAPE_CLICK);
    yield* capeToEnd(m);
  }
  yield* holdWaveEndCheck(m);
}
