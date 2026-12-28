import { attackerScript, tile, type AttackerApi, type ScriptSteps } from "ba-sim";
import { cleanUpWhileWaiting, fightWestThenDarkBow, inSpawnSight, type WestFight } from "ba-sim/utils/attacker";
import { chebyshev, TICK, waveTick } from "ba-sim/utils/basics";
import { fightOrBringRps, holdRpLures, rpFollower, type RpLures } from "ba-sim/utils/calls";
import { lastHealerOut, nextHealerSpawnTick, spawnedFrom, luredTo, expectFood } from "ba-sim/utils/penance";
import { capeWithGuaranteedInterface, holdWithMoreTime } from "ba-sim/utils/wave-end";
import { RESERVE_WAIT } from "ba-sim/tiles";
import { W9_STANDARD_FOODS } from "ba-sim/presets";
// If an rp follows you out west from here, bring it to the cannon platform. This tile pins it at (37,35) where healer
// can reach it.
const RP_PIN = tile(39, 35);
const RP_LURES: RpLures = { from: 30.0, byTick: waveTick(84.0), until: 48.0, holdOn: RP_PIN };
// 2 ticks from here to the wait tile, arrive on 66.0
const STEP_TO_EIGHTH_WAIT = 64.8;
// Cannon platform, stall here with the 66s lured north of the cannon. Going to (42,29) often loses the 30s, 36s or 48s.
const STALL_TILE = tile(42, 33);
// stall here if you have rps and the 60s went to def
const RP_HOLD = tile(40, 31);
// how long to wait for the 66s to lure on you before walking to the platform
const LURE_WAIT = 4;
// Cooking cape 4.8s after the 66s spawns for an 87.0 end. Wait until then even if the 8th came at 60.0, an earlier
// stall delays the last runner.
const CAPE_AFTER_SPAWN = 4.8;
const USUAL_EIGHTH = 66.0;
const CAPE = "cooking-cape";

/**
 * Grab arrows, run up west side, fighters first. Claw spec 30s and 36s fighters, dark bow the 48s from the edge of
 * healer los.
 * Wait sw of the cannon for the 66s (60s if a healer dies early), lure it onto the platform. Cooking cape for 87.0,
 * force the wave end.
 * If an rp follows you out west, pull it to the cannon and let 2a handle the rest.
 */
export default attackerScript({
  id: "w9-standard-main",
  name: "Standard main",
  role: "attacker",
  waves: [9],
  formats: ["DuoAtt"],
  *run(m) {
    expectFood(m, W9_STANDARD_FOODS);
    m.keepCalling();
    if (yield* fightOrBringRps(m, RP_LURES, (resumed) => westThenBack(m, resumed))) {
      yield* backToTheCannon(m);
    }
    yield* m.send(...m.clicks.wield(CAPE));
    // still step if the 8th comes out when you didn't expect it, e.g. a healer died out of view
    const stepDue = () =>
      m.time >= STEP_TO_EIGHTH_WAIT - TICK / 2 || earlyEighthDue(m) || lastHealerOut(m) || rpNorthOfCannon(m);
    yield* cleanUpWhileWaiting(m, stepDue);
    yield* m.walkTo(RESERVE_WAIT);
    const eighth = () => m.game.healer(m.game.healersTotal);
    yield* cleanUpWhileWaiting(m, () => eighth() !== undefined);
    const spawn = eighth()!.spawnedOn * TICK;
    const lured = yield* m.waitUntil(() => luredOnMe(m), LURE_WAIT);
    // if the 60s went to def, it stays on the east side of the cannon, so hold rps instead
    const elsewhere = !lured && spawn < USUAL_EIGHTH - TICK / 2;
    if (elsewhere) {
      m.note("main holds its rps");
    }
    yield* m.walkTo(elsewhere ? RP_HOLD : STALL_TILE);
    const capeAt = Math.max(spawn, USUAL_EIGHTH) + CAPE_AFTER_SPAWN;
    yield* cleanUpWhileWaiting(m, () => m.time >= capeAt - TICK / 2);
    yield* capeWithGuaranteedInterface(m, CAPE);
    yield* holdWithMoreTime(m);
  },
});

const SPECCED_SPAWNS = [30.0, 36.0];
const RAN_UP = 12.0;
const FIGHT: WestFight = {
  kind: "fighter",
  home: tile(16, 44),
  specs: SPECCED_SPAWNS,
  lastSpawn: 48.0,
  // edge of healer los, dark bow the 48s fighter from here
  darkBowTile: tile(26, 37),
  leaveForDarkBow: 42.6,
  // must leave by now to make the dark bow tile by 48.0
  latestLeave: 44.4,
  // running up passes right by healer los, still take the shot at the 6s ranger there
  offLimits: (m, at, ticksAhead) => (m.time < RAN_UP ? inSpawnSight(m, at, ticksAhead) : m.game.healerSpawnCanSee(at)),
  // bow tag brings the 30s fighter closer for the spec
  tagFresh: (npc) =>
    npc.kind === "fighter" && spawnedFrom(npc, SPECCED_SPAWNS[0]!) && !spawnedFrom(npc, SPECCED_SPAWNS[1]!),
};

// Stay out of healer los until the dark bow, then head back to the cannon. Bring any rp that lures on you after the
// fight.
function* westThenBack(m: AttackerApi, resumed: boolean): ScriptSteps {
  let west = true;
  function* steps(): ScriptSteps {
    yield* fightWestThenDarkBow(m, FIGHT, resumed);
    west = false;
    yield* backToTheCannon(m);
  }
  yield* holdRpLures(m, steps(), (at) => west && m.game.healerSpawnCanSee(at));
}

// northeast toward the cannon, then sw of it, out of relure range of the 30s, 36s and 48s
const ROUTE = [tile(36, 30), tile(40, 30)];

function* backToTheCannon(m: AttackerApi): ScriptSteps {
  for (const at of ROUTE) {
    yield* m.walkTo(at);
  }
}

// If a healer dies before the 60.0 check, the 8th comes out then. Lure it like a 66s, step 2 ticks early.
const EARLY_EIGHTH = 60.0;
const STEP_TO_EARLY_WAIT = 58.8;

// whether to step to the wait tile for an 8th on the 60.0 check, going by health bars
function earlyEighthDue(m: AttackerApi): boolean {
  if (m.time < STEP_TO_EARLY_WAIT - TICK / 2 || m.time >= EARLY_EIGHTH || m.game.healersToSpawn === 0) {
    return false;
  }
  return nextHealerSpawnTick(m) === waveTick(EARLY_EIGHTH);
}

// An rp on you gets stuck north of the cannon while you wait on the west side. Step over early so it comes down the
// east side and leaves the north for the 66s.
const BRING_RP_EAST = 61.2;
const NORTH_OF_CANNON_FROM = 35;

// whether you need to bring an rp from the north of the cannon down its east side
function rpNorthOfCannon(m: AttackerApi): boolean {
  const rp = rpFollower(m);
  return rp !== undefined && rp.position.y >= NORTH_OF_CANNON_FROM && m.time >= BRING_RP_EAST - TICK / 2;
}

// whether the 66s is on you
function luredOnMe(m: AttackerApi): boolean {
  const eighth = m.game.healer(m.game.healersTotal);
  const on = eighth === undefined ? null : luredTo(m, eighth);
  return on !== null && chebyshev(on, m.me.position) <= 1;
}
