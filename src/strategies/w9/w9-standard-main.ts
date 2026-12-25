import { attackerScript, tile, type AttackerApi, type ScriptSteps } from "ba-sim";
import { fightWestThenDarkBow, inSpawnSight, type WestFight } from "ba-sim/utils/attacker";
import { chebyshev, TICK, waveTick } from "ba-sim/utils/basics";
import { holdRpLures, rpFollower } from "ba-sim/utils/calls";
import { deathAfter, spawnTicks, unseenDeaths, lastHealerOut, spawnedFrom } from "ba-sim/utils/penance";
import { capeWithGuaranteedInterface, holdWithMoreTime } from "ba-sim/utils/wave-end";

// the fighters the main claw specs spawn then
const SPECCED_SPAWNS = [30.0, 36.0];
const RAN_UP = 12.0;
const FIGHT: WestFight = {
  kind: "fighter",
  home: tile(16, 44),
  specs: SPECCED_SPAWNS,
  lastSpawn: 48.0,
  // the edge of the healers' sight, where the main dark bows the 48s fighter
  darkBowTile: tile(26, 37),
  leaveForDarkBow: 42.6,
  // still reaches the dark bow tile by 48.0
  latestLeave: 44.4,
  // the run-up passes beside the healers' sight, where the 6s ranger still gets its shot
  offLimits: (m, at, ticksAhead) => (m.time < RAN_UP ? inSpawnSight(m, at, ticksAhead) : m.game.healerSpawnCanSee(at)),
  // a bow shot brings the 30s fighter closer before its spec
  tagFresh: (npc) =>
    npc.kind === "fighter" && spawnedFrom(npc, SPECCED_SPAWNS[0]!) && !spawnedFrom(npc, SPECCED_SPAWNS[1]!),
};
// north-east toward the cannon, then south-west of it, out of the usual relure range of the 30s, 36s and 48s
const ROUTE = [tile(36, 30), tile(40, 30)];
// in range of the 66s's spawn
const EIGHTH_WAIT = tile(43, 30);
// 2 ticks from the wait reach the tile on 66.0
const STEP_TO_EIGHTH_WAIT = 64.8;
// An rp lured onto the main stops north of the cannon while the main waits west of it. The main steps over this early
// instead, so the rp comes down the east side and leaves the north to the 66s.
const BRING_RP_EAST = 61.2;
const NORTH_OF_CANNON_FROM = 35;
// A healer dying before the 60.0 check brings the 8th out then, which the main lures as it would a 66s. The step comes
// 2 ticks early like the 66s's.
const EARLY_EIGHTH = 60.0;
const STEP_TO_EARLY_WAIT = 58.8;
// the healers alive at once on wave 9, out of 8
const HEALER_CAP = 6;
// The cannon platform, where the main stalls with the 66s lured north of the cannon. A step to (42,29) often loses the
// 30s, 36s or 48s.
const STALL_TILE = tile(42, 33);
// where the main stalls with rps lured onto it, when the 60s went to the defender
const RP_HOLD = tile(40, 31);
// the most ticks the main waits for the 66s to lure onto it before the walk to the platform
const LURE_WAIT = 4;
// The cooking cape 4.8s after the 66s's spawn stalls for an 87.0 end. It waits for that time after a 60.0 8th too,
// since an earlier stall holds back the last runner's spawn check.
const CAPE_AFTER_SPAWN = 4.8;
const USUAL_EIGHTH = 66.0;
const CAPE = "cooking-cape";

/**
 * Wave 9 Standard. Takes arrows and runs up the west side, killing fighters and helping with rangers, out of the
 * healers' sight in the first call. Claw specs the 30s and 36s fighters and dark bows the 48s fighter from the edge of
 * the healers' sight. Then waits south-west of the cannon for the 66.0 healer spawn, or the 60.0 one when a healer dies
 * before that check, and lures it onto the cannon platform. Stalls with the cooking cape for an 87.0 end, and forces
 * the wave end on the last death.
 */
export default attackerScript({
  id: "w9-standard-main",
  name: "Standard main",
  role: "attacker",
  waves: [9],
  formats: ["DuoAtt"],
  *run(m) {
    m.keepCalling();
    // an rp lured onto the main comes back to the cannon with it
    let west = true;
    const untilBack = westThenBack(m, () => (west = false));
    yield* holdRpLures(m, untilBack, (at) => west && m.game.healerSpawnCanSee(at));
    yield* m.send(...m.clicks.wield(CAPE));
    // an 8th the main didn't see coming (e.g. after a death out of view) still gets the step once it's out
    const stepDue = () =>
      m.time >= STEP_TO_EIGHTH_WAIT - TICK / 2 || earlyEighthDue(m) || lastHealerOut(m) || rpNorthOfCannon(m);
    yield* m.waitUntil(stepDue, Infinity);
    yield* m.walkTo(EIGHTH_WAIT);
    const eighth = () => m.game.healer(m.game.healersTotal);
    yield* m.waitUntil(() => eighth() !== undefined, Infinity);
    const spawn = eighth()!.spawnedOn * TICK;
    const lured = yield* m.waitUntil(() => luredOnMe(m), LURE_WAIT);
    // a 60s that went to the defender stays on the cannon's east side, so the main takes rps from the hold tile
    const elsewhere = !lured && spawn < USUAL_EIGHTH - TICK / 2;
    if (elsewhere) {
      m.note("main holds its rps");
    }
    yield* m.walkTo(elsewhere ? RP_HOLD : STALL_TILE);
    yield* m.waitUntilTime(Math.max(spawn, USUAL_EIGHTH) + CAPE_AFTER_SPAWN);
    yield* capeWithGuaranteedInterface(m, CAPE);
    yield* holdWithMoreTime(m);
  },
});

// out of the healers' sight until the dark bow's shot, then back toward the cannon
function* westThenBack(m: AttackerApi, onShot: () => void): ScriptSteps {
  yield* fightWestThenDarkBow(m, FIGHT);
  onShot();
  for (const at of ROUTE) {
    yield* m.walkTo(at);
  }
}

// whether it's time to step to the wait for an 8th that comes on the 60.0 check, by the healers' health bars
function earlyEighthDue(m: AttackerApi): boolean {
  if (m.time < STEP_TO_EARLY_WAIT - TICK / 2 || m.time >= EARLY_EIGHTH || m.game.healersToSpawn === 0) {
    return false;
  }
  const living = m.game.healers.filter(({ dying }) => !dying);
  const deaths = [...living.map((healer) => deathAfter(healer, 0, m.game.tick)), ...unseenDeaths(m)];
  return spawnTicks(m.game, deaths, HEALER_CAP)[0] === waveTick(EARLY_EIGHTH);
}

// whether it's time to bring an rp stopped north of the cannon down its east side
function rpNorthOfCannon(m: AttackerApi): boolean {
  const rp = rpFollower(m);
  return rp !== undefined && rp.position.y >= NORTH_OF_CANNON_FROM && m.time >= BRING_RP_EAST - TICK / 2;
}

// whether the 66s targets the main
function luredOnMe(m: AttackerApi): boolean {
  const eighth = m.game.healer(m.game.healersTotal);
  return eighth?.target?.kind === "player" && chebyshev(eighth.target.position, m.me.position) <= 1;
}
