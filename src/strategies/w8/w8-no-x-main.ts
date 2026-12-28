import { attackerScript, tile, type AttackerApi } from "ba-sim";
import { fightWestThenDarkBow, type WestFight } from "ba-sim/utils/attacker";
import { chebyshev, waveTick } from "ba-sim/utils/basics";
import { hasDied, livingHealer, spawnedFrom, luredTo } from "ba-sim/utils/penance";
import { capeWithGuaranteedInterface, holdWaveEndCheck } from "ba-sim/utils/wave-end";
import { EAST_TRAP, RESERVE_STALL, RESERVE_WAIT } from "ba-sim/tiles";

const SPECCED_SPAWNS = [30.0, 36.0];
const FIGHT: WestFight = {
  kind: "fighter",
  home: tile(16, 44),
  specs: SPECCED_SPAWNS,
  lastSpawn: 42.0,
  // far west, out of the healers' way
  darkBowTile: tile(17, 38),
  leaveForDarkBow: 39.6,
  // must leave by now to make the dark bow tile by 42.0
  latestLeave: 40.2,
  // bow tag brings the 30s fighter closer for the spec
  tagFresh: (npc) =>
    npc.kind === "fighter" && spawnedFrom(npc, SPECCED_SPAWNS[0]!) && !spawnedFrom(npc, SPECCED_SPAWNS[1]!),
};
// down the west side and around the cannons, away from the 36s on def
const ROUTE = [tile(17, 29), tile(30, 29)];
// out of relure range of the 30s and 36s by the east cannon, same as W7
const OUT_OF_RELURE_RANGE = tile(41, 30);
// 2 ticks from here to the wait tile, arrive on 60.0
const STEP_TO_SIXTY_WAIT = 58.8;
const SIXTY_HEALER = 7;
type Cape = "woodcutting-cape" | "cooking-cape" | "achievement-cape";
const ON_TIME_CAPE: Cape = "woodcutting-cape";

/**
 * Grab arrows, run up west side, fighters first. Claw spec 30s and 36s fighters, dark bow the 42s (2a finishes it if
 * needed).
 * Go around the cannons to wait for the 60s, cape for the likely end, force the wave end.
 */
export default attackerScript({
  id: "w8-no-x-main",
  name: "No X main",
  role: "attacker",
  waves: [8],
  formats: ["DuoAtt"],
  *run(m) {
    m.keepCalling();
    yield* fightWestThenDarkBow(m, FIGHT);
    for (const at of ROUTE) {
      yield* m.walkTo(at);
    }
    yield* m.walkTo(OUT_OF_RELURE_RANGE);
    yield* m.send(...m.clicks.wield(ON_TIME_CAPE));
    yield* m.waitUntilTime(STEP_TO_SIXTY_WAIT);
    yield* m.walkTo(RESERVE_WAIT);
    yield* m.waitUntil(() => m.game.healer(SIXTY_HEALER) !== undefined, Infinity);
    yield* m.startWalking(RESERVE_STALL);
    yield* capeWithGuaranteedInterface(m, capeFor(m));
    yield* holdWaveEndCheck(m);
  },
});

const LATE_CAPE: Cape = "cooking-cape";
const SIXTY_SPAWN = 60.0;
const THIRTY = 5;
const THIRTY_SIX = 6;

/**
 * Woodcutting cape for 75.0 if the 30s and 36s are lured or near trap and the 60s is on time and on you, otherwise a
 * longer cape.
 */
function capeFor(m: AttackerApi): Cape {
  const sixty = m.game.healer(SIXTY_HEALER);
  const onTime = sixty?.spawnedOn === waveTick(SIXTY_SPAWN);
  const on = sixty === undefined ? null : luredTo(m, sixty);
  const onMe = on !== null && chebyshev(on, m.me.position) <= 1;
  const placed = wellPlaced(m, THIRTY) && wellPlaced(m, THIRTY_SIX);
  const cape = onTime && onMe && placed ? ON_TIME_CAPE : LATE_CAPE;
  m.note(`cape: ${cape}`);
  return m.me.canStall(cape) ? cape : ON_TIME_CAPE;
}

// def lures the 30s and 36s to these, east of cannon and in the cubby
const LURE_SPOTS = [tile(43, 33), tile(42, 31)];
const LURED_REACH = 3;
// also fine if they're this close to trap
const NEAR_TRAP = 4;

// whether it's dead, lured east of cannon, or wandering near trap
function wellPlaced(m: AttackerApi, healerId: number): boolean {
  const healer = livingHealer(m, healerId);
  if (healer === undefined) {
    return hasDied(m, healerId);
  }
  const { position } = healer;
  return (
    LURE_SPOTS.some((spot) => chebyshev(position, spot) <= LURED_REACH) || chebyshev(position, EAST_TRAP) <= NEAR_TRAP
  );
}
