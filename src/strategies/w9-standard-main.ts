import { chebyshev, teammateScript, tile, type PlayerApi, type ScriptSteps } from "ba-sim";
import {
  fightWestThenDarkBow,
  holdRpLures,
  rpFollower,
  guaranteedInterface,
  holdWaveEndCheck,
  spawnedFrom,
  type WestFight,
} from "ba-sim/strats";

const TICK = 0.6;
// the fighters the main claw specs spawn then (user)
const SPECCED_SPAWNS = [30.0, 36.0];
const FIGHT: WestFight = {
  kind: "fighter",
  home: tile(16, 44),
  specs: SPECCED_SPAWNS,
  lastSpawn: 48.0,
  // the edge of the healers' sight, where the main dark bows the 48s fighter (user, recording)
  darkBowTile: tile(26, 37),
  leaveForDarkBow: 42.6,
  // still reaches the dark bow tile by 48.0
  latestLeave: 44.4,
  // a bow shot brings the 30s fighter closer before its spec
  tagFresh: (npc) =>
    npc.kind === "fighter" && spawnedFrom(npc, SPECCED_SPAWNS[0]!) && !spawnedFrom(npc, SPECCED_SPAWNS[1]!),
};
// north-east toward the cannon, then south-west of it, out of the usual relure range of the 30s, 36s and 48s (recording)
const ROUTE = [tile(36, 30), tile(40, 30)];
// in range of the 66s's spawn (recording)
const EIGHTH_WAIT = tile(43, 30);
// 2 ticks from the wait reach the tile on 66.0
const STEP_TO_EIGHTH_WAIT = 64.8;
// The cannon platform, where the main stalls with the 66s lured north of the cannon. A step to (42,29) often loses the
// 30s, 36s or 48s (user).
const STALL_TILE = tile(42, 33);
// the most ticks the main waits for the 66s to lure onto it before the walk to the platform
const LURE_WAIT = 4;
// the cooking cape 4.8s after the 66s's spawn stalls for an 87.0 end (user, recording)
const CAPE_AFTER_SPAWN = 4.8;
const CAPE = "cooking-cape";

/**
 * Wave 9 Standard. Takes arrows and runs up the west side, killing fighters and helping with rangers, out of the
 * healers' sight in the first call. Claw specs the 30s and 36s fighters and dark bows the 48s fighter from the edge of
 * the healers' sight. Then waits south-west of the cannon for the 66.0 healer spawn, lures it onto the cannon platform
 * and stalls with the cooking cape for an 87.0 end, forcing the wave end on the last death (user).
 */
export default teammateScript({
  id: "w9-standard-main",
  name: "W9 Standard main",
  role: "attacker",
  waves: [9],
  *run(m) {
    m.keepCalling();
    // an rp lured onto the main comes back to the cannon with it (user)
    yield* holdRpLures(m, westThenBack(m));
    yield* m.send(...m.clicks.wield(CAPE));
    yield* m.waitUntilTime(STEP_TO_EIGHTH_WAIT);
    yield* m.walkTo(EIGHTH_WAIT);
    const eighth = () => m.game.healers.find(({ id }) => id === m.game.healersTotal);
    yield* m.waitUntil(() => eighth() !== undefined, Infinity);
    const spawn = eighth()!.spawnedOn * TICK;
    yield* m.waitUntil(() => luredOnMe(m), LURE_WAIT);
    yield* m.walkTo(STALL_TILE);
    yield* m.waitUntilTime(spawn + CAPE_AFTER_SPAWN);
    yield* cape(m);
    yield* holdWaveEndCheck(m);
  },
});

function* westThenBack(m: PlayerApi): ScriptSteps {
  // the 2a kills the 48s fighter while the main brings an rp back, since the dark bow's walks lose it (user)
  yield* fightWestThenDarkBow(m, { ...FIGHT, skipDarkBow: () => rpFollower(m) !== undefined });
  for (const at of ROUTE) {
    yield* m.walkTo(at);
  }
}

// whether the 66s targets the main
function luredOnMe(m: PlayerApi): boolean {
  const eighth = m.game.healers.find(({ id }) => id === m.game.healersTotal);
  return eighth?.target?.kind === "player" && chebyshev(eighth.target.position, m.me.position) <= 1;
}

/** Tells the new call and reads the note and the tablet with the cape emote, so their second interface holds the check. */
function* cape(m: PlayerApi): ScriptSteps {
  const tell = m.toTell === null ? [] : [m.clicks.tell(m.toTell)];
  if (!m.me.wears(CAPE)) {
    yield* m.send(...tell, ...m.clicks.wield(CAPE));
    yield* m.send(...guaranteedInterface(m), m.clicks.capeEmote());
    return;
  }
  yield* m.send(...tell, ...guaranteedInterface(m), m.clicks.capeEmote());
}
