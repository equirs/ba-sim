import { chebyshev, sameTile, teammateScript, TICK, tile, type PlayerApi, type ScriptSteps } from "ba-sim";
import {
  darkBowLast,
  fightWestThenDarkBow,
  guaranteedInterface,
  holdWaveEndCheck,
  stopWhen,
  TEN_RUN_UP,
  type WestFight,
} from "ba-sim/strats";

const FIGHT: WestFight = {
  kind: "fighter",
  home: tile(16, 45),
  specs: [30.0],
  lastSpawn: 36.0,
  // in the healer spawn's sight, where the 36s picks the main (recording)
  darkBowTile: tile(24, 40),
  leaveForDarkBow: 33.0,
  latestLeave: 34.2,
  lastBow: "msb",
  runUp: TEN_RUN_UP,
};
const IN_SIGHT_BY = 34.8;
const THIRTY_SIX = 5;
const FORTY_TWO = 6;
// in the spawn's sight beside the cannon, where the 42s follows the main too (recording)
const LURE_TILE = tile(24, 32);
// on the cannon's ramp, where the 36s pockets on (23,31), then one south so the 42s settles on (24,32) (user)
const RAMP = tile(21, 31);
const POCKET = tile(23, 31);
const RAMP_SOUTH = tile(21, 32);
const POCKETED_BY = 45.6;
const THIRTY_SIX_NEAR = 3;
// the cooking cape's stall from 51.0 holds to 66.0 (user)
const CAPE = "cooking-cape";
const CAPE_CLICK = 50.4;
// with the reserves at 42, 48 and 54, the X 69s ending: woodcutting at 56.4 for 69.0 (user)
const LATE_CAPE = "woodcutting-cape";
const LATE_CAPE_CLICK = 56.4;
const SIXTY_CAPE_CLICK = 60.0;

/**
 * Wave 10 X 66s. Runs up the west side and fights fighters out of the healers' sight, claw speccing the 30s and magic
 * shortbow speccing the 36s from the spawn's sight. Brings the 36s and 42s healers to the cannon, pocketing the 36s on
 * (23,31), and capes cooking at 50.4 for 66.0. With the first reserve late, it ends like X 69s (user).
 */
export default teammateScript({
  id: "w10-x-66s-main",
  name: "W10 X 66s main",
  role: "attacker",
  waves: [10],
  *run(m) {
    m.keepCalling();
    // the 36s picks from the players its spawn sees, so the main steps into sight for it whatever it's fighting
    const outOfSight = () => m.time >= IN_SIGHT_BY && !m.game.healerSpawnCanSee(m.me.position);
    if (yield* stopWhen(outOfSight, fightWestThenDarkBow(m, FIGHT))) {
      yield* m.walkTo(FIGHT.darkBowTile);
      yield* darkBowLast(m, "fighter", FIGHT.lastSpawn, { bow: "msb" });
    }
    yield* m.send(...m.clicks.wield(CAPE), m.clicks.walk(LURE_TILE));
    yield* m.waitUntilTime(36.6);
    if (m.game.healersOut < THIRTY_SIX) {
      yield* lateEnding(m);
      return;
    }
    // the 42s picks a tick after it spawns, and a late one has to go without the main before the 36s comes beside
    yield* m.waitUntil(() => m.game.healer(FORTY_TWO)?.target != null || thirtySixNear(m));
    yield* m.walkTo(RAMP);
    yield* m.waitUntil(() => pocketed(m) || m.time >= POCKETED_BY - TICK / 2);
    yield* m.walkTo(RAMP_SOUTH);
    yield* m.waitUntilTime(CAPE_CLICK);
    // a reserve still to come would be held back by the stall, so the cape waits for it
    yield* m.waitUntil(() => m.game.healersOut === m.game.healersTotal, Infinity);
    yield* m.send(m.clicks.capeEmote());
    yield* holdWaveEndCheck(m);
  },
});

function thirtySixNear(m: PlayerApi): boolean {
  const healer = m.game.healer(THIRTY_SIX);
  return healer !== undefined && chebyshev(healer.position, m.me.position) <= THIRTY_SIX_NEAR;
}

function pocketed(m: PlayerApi): boolean {
  const healer = m.game.healer(THIRTY_SIX);
  return healer === undefined || healer.dying || sameTile(healer.position, POCKET);
}

// lures the 42s from the cannon and capes woodcutting at 56.4, or cooking at 60.0 for a 60 spawn, like X 69s (user)
function* lateEnding(m: PlayerApi): ScriptSteps {
  m.note("first reserve late");
  yield* m.waitUntilTime(48.0);
  yield* m.walkTo(RAMP_SOUTH);
  yield* m.waitUntilTime(LATE_CAPE_CLICK - TICK);
  if (m.game.healersOut < m.game.healersTotal) {
    yield* m.waitUntilTime(SIXTY_CAPE_CLICK);
    yield* m.send(...guaranteedInterface(m), m.clicks.capeEmote());
  } else {
    yield* m.send(...m.clicks.wield(LATE_CAPE));
    yield* m.waitUntilTime(LATE_CAPE_CLICK);
    yield* m.send(m.clicks.capeEmote());
  }
  yield* holdWaveEndCheck(m);
}
