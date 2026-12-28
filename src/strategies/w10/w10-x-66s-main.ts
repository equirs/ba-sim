import { attackerScript, tile, type AttackerApi, type ScriptSteps } from "ba-sim";
import {
  darkBowLast,
  darkBowWhileWaiting,
  fightWestThenDarkBow,
  inSpawnSightBefore,
  tagSixFirst,
  type WestFight,
} from "ba-sim/utils/attacker";
import { chebyshev, sameTile, TICK, stopWhen } from "ba-sim/utils/basics";
import { heardChat, lastTypedTime } from "ba-sim/utils/calls";
import { TEN_RUN_UP } from "ba-sim/utils/movement";
import { capeToEnd, guaranteedInterface, holdWaveEndCheck } from "ba-sim/utils/wave-end";
import { CANNON_LURE } from "ba-sim/tiles/w10";
import { likelyTarget } from "ba-sim/utils/penance";

const SECOND_CALL = 30.0;
const FIGHT: WestFight = {
  kind: "fighter",
  // beside the 2a on (16,45), not stacked on them
  home: tile(16, 44),
  specs: [30.0],
  lastSpawn: 36.0,
  // in healer spawn los, 36s lures on you here
  darkBowTile: tile(24, 40),
  leaveForDarkBow: 33.0,
  latestLeave: 34.2,
  lastBow: "msb",
  runUp: TEN_RUN_UP,
  // only main goes in healer spawn los, and not in first call
  offLimits: inSpawnSightBefore(SECOND_CALL),
};
const IN_SIGHT_BY = 34.8;
const THIRTY_SIX = 5;
const FORTY_TWO = 6;
const FORTY_TWO_OUT = 42.0;
// friends chat call if a reserve is missing, so the team plays for 69.0
const NO_THIRTY_SIX = "no 36";
const NO_FORTY_TWO = "no 42";
// cannon ramp, 36s gets stuck in the pocket at (23,31). then go 1s so the 42s ends up on (24,32)
const RAMP = tile(21, 31);
const RAMP_SOUTH = tile(21, 32);
const POCKETED_BY = 45.6;
// cooking cape holds from 51.0 to 66.0
const CAPE = "cooking-cape";
const CAPE_CLICK = 50.4;
const GOAL = 66;

/**
 * Run up west side, fighters first, out of healer los. Claw spec the 30s fighter, msb spec the 36s from healer spawn
 * los.
 * Bring the 36s and 42s to the cannon, pocket the 36s on (23,31), cooking cape at 50.4 for 66.0. If the 36s or 42s is
 * missing, call it and end like X 69s.
 */
export default attackerScript({
  id: "w10-x-66s-main",
  name: "X 66s main",
  role: "attacker",
  waves: [10],
  formats: ["DuoAtt"],
  *run(m) {
    m.keepCalling();
    // 36s lures on someone it can see as it spawns, so step into los no matter what you're fighting
    const outOfSight = () => m.time >= IN_SIGHT_BY && !m.game.healerSpawnCanSee(m.me.position);
    if (yield* stopWhen(outOfSight, fightWestThenDarkBow(m, { ...FIGHT, ...tagSixFirst(m, "fighter") }))) {
      yield* m.walkTo(FIGHT.darkBowTile);
      yield* darkBowLast(m, "fighter", FIGHT.lastSpawn, { bow: "msb" });
    }
    yield* m.send(...m.clicks.wield(CAPE), m.clicks.walk(CANNON_LURE));
    // dark bow anything in reach while waiting on the lure tile
    yield* darkBowWhileWaiting(m, () => m.time >= 36.6);
    if (m.game.healersOut < THIRTY_SIX) {
      callMissing(m, NO_THIRTY_SIX);
      yield* lateEnding(m);
      return;
    }
    // 42s picks a target a tick after spawning. if it's late, go without it before the 36s reaches you
    const noFortyTwoYet = () => m.time >= FORTY_TWO_OUT - TICK / 2 && m.game.healersOut < FORTY_TWO;
    const picked = () => {
      const fortyTwo = m.game.healer(FORTY_TWO);
      return fortyTwo !== undefined && likelyTarget(m, fortyTwo) !== null;
    };
    yield* darkBowWhileWaiting(m, () => picked() || thirtySixNear(m) || noFortyTwoYet());
    yield* m.startWalking(RAMP);
    // no 42s: only bring the 36s, def lures the 48s and 54s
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
    // wait for any missing reserve before caping, the stall would delay it
    yield* m.waitUntil(() => m.game.healersOut === m.game.healersTotal, Infinity);
    // use the guaranteed interface if healer restocked late and called a later end
    const later = (lastTypedTime(m, "healer") ?? 0) > GOAL;
    yield* capeToEnd(m, ...(later ? guaranteedInterface(m) : []));
    yield* holdWaveEndCheck(m);
  },
});

// you weren't watching the spawn before the 36s, so you can't always be sure
function callMissing(m: AttackerApi, call: string): void {
  if (!heardChat(m, call)) {
    m.chat(call);
  }
}

const THIRTY_SIX_NEAR = 3;

function thirtySixNear(m: AttackerApi): boolean {
  const healer = m.game.healer(THIRTY_SIX);
  return healer !== undefined && chebyshev(healer.position, m.me.position) <= THIRTY_SIX_NEAR;
}

const POCKET = tile(23, 31);

function pocketed(m: AttackerApi): boolean {
  const healer = m.game.healer(THIRTY_SIX);
  return healer === undefined || healer.dying || sameTile(healer.position, POCKET);
}

// lure the 42s and 48s from the cannon, end like X 69s
function* lateEnding(m: AttackerApi): ScriptSteps {
  m.note("first reserve late");
  yield* m.waitUntilTime(48.0);
  yield* m.walkTo(RAMP_SOUTH);
  yield* lateCape(m);
}

// reserves at 42, 48 and 54, so same end as X 69s: woodcutting at 56.4 for 69.0
const LATE_CAPE = "woodcutting-cape";
const LATE_CAPE_CLICK = 56.4;
const SIXTY_CAPE_CLICK = 60.0;

// woodcutting at 56.4 for 69.0, or cooking at 60.0 if there's a 60 spawn, like X 69s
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
