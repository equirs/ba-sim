import { chebyshev, teammateScript, tile, type PlayerApi, type ScriptSteps } from "ba-sim";
import { EAST_TRAP } from "ba-sim/tiles";
import {
  fightWestThenDarkBow,
  guaranteedInterface,
  hasDied,
  holdWaveEndCheck,
  spawnedFrom,
  type WestFight,
} from "ba-sim/strats";

// the fighters the main claw specs spawn then (user)
const SPECCED_SPAWNS = [30.0, 36.0];
const FIGHT: WestFight = {
  kind: "fighter",
  home: tile(16, 44),
  specs: SPECCED_SPAWNS,
  lastSpawn: 42.0,
  // far west, out of the healers' way (recording)
  darkBowTile: tile(17, 38),
  leaveForDarkBow: 39.6,
  // still reaches the dark bow tile by 42.0
  latestLeave: 40.2,
  // a bow shot brings the 30s fighter closer before its spec
  tagFresh: (npc) =>
    npc.kind === "fighter" && spawnedFrom(npc, SPECCED_SPAWNS[0]!) && !spawnedFrom(npc, SPECCED_SPAWNS[1]!),
};
// up the west side and along the north of the cannons, away from the 36s on the defender (user's recording)
const ROUTE = [tile(17, 29), tile(30, 29)];
// out of the usual relure range of the 30s and 36s by the east cannon (as on wave 7)
const OUT_OF_RELURE_RANGE = tile(41, 30);
// in range of the 60s's spawn (user)
const SIXTY_WAIT = tile(43, 30);
// 2 ticks from the relure-safe tile reach the wait tile on 60.0
const STEP_TO_SIXTY_WAIT = 58.8;
const SIXTY_HEALER = 7;
// a step south-west once the 60s spawns (user)
const STALL_TILE = tile(42, 29);
type Cape = "woodcutting-cape" | "cooking-cape" | "achievement-cape";
const ON_TIME_CAPE: Cape = "woodcutting-cape";
const LATE_CAPE: Cape = "cooking-cape";
const SIXTY_SPAWN = 60.0;
const TICK = 0.6;
const THIRTY = 5;
const THIRTY_SIX = 6;
// where the defender lures the 30s and 36s, east of the cannon and in its cubby (user)
const LURE_SPOTS = [tile(43, 33), tile(42, 31)];
const LURED_REACH = 3;
// a 30s or 36s this close to the trap is fine too (user)
const NEAR_TRAP = 4;

/**
 * Wave 8 No X. Takes arrows and runs up the west side, killing fighters and helping with rangers, out of the healers'
 * sight in the first call. Claw specs the 30s and 36s fighters and dark bows the 42s fighter, which the 2nd attacker
 * finishes if it lives. Then runs north around the cannons to wait for the 60.0 healer spawn, stalls with a cape for the
 * likely end and forces the wave end on the last death.
 */
export default teammateScript({
  id: "w8-no-x-main",
  name: "W8 No X main",
  role: "attacker",
  waves: [8],
  *run(m) {
    m.keepCalling();
    yield* fightWestThenDarkBow(m, FIGHT);
    for (const at of ROUTE) {
      yield* m.walkTo(at);
    }
    yield* m.walkTo(OUT_OF_RELURE_RANGE);
    yield* m.send(...m.clicks.wield(ON_TIME_CAPE));
    yield* m.waitUntilTime(STEP_TO_SIXTY_WAIT);
    yield* m.walkTo(SIXTY_WAIT);
    yield* m.waitUntil(() => m.game.healers.some(({ id }) => id === SIXTY_HEALER), Infinity);
    yield* m.startWalking(STALL_TILE);
    yield* cape(m, capeFor(m));
    yield* holdWaveEndCheck(m);
  },
});

// whether the healer is dead, lured east of the cannon, or wandering close to the trap (user)
function wellPlaced(m: PlayerApi, healerId: number): boolean {
  const healer = m.game.healers.find(({ id, dying }) => id === healerId && !dying);
  if (healer === undefined) {
    return hasDied(m, healerId);
  }
  const { position } = healer;
  return (
    LURE_SPOTS.some((spot) => chebyshev(position, spot) <= LURED_REACH) || chebyshev(position, EAST_TRAP) <= NEAR_TRAP
  );
}

/**
 * Returns the woodcutting cape for 75.0 when the 30s and 36s are lured or near the trap, and the 60s spawned on time and
 * lured onto the main, else a longer cape (user).
 */
function capeFor(m: PlayerApi): Cape {
  const sixty = m.game.healers.find(({ id }) => id === SIXTY_HEALER);
  const onTime = sixty?.spawnedOn === Math.round(SIXTY_SPAWN / TICK);
  const onMe = sixty?.target?.kind === "player" && chebyshev(sixty.target.position, m.me.position) <= 1;
  const placed = wellPlaced(m, THIRTY) && wellPlaced(m, THIRTY_SIX);
  const cape = onTime && onMe && placed ? ON_TIME_CAPE : LATE_CAPE;
  m.note(`cape: ${cape}`);
  return m.me.canStall(cape) ? cape : ON_TIME_CAPE;
}

/**
 * Tells the new call and reads the note and the tablet with the cape emote, so their second interface holds the check. A
 * cape other than the one worn goes on a tick ahead of the emote, as mains do.
 */
function* cape(m: PlayerApi, which: Cape): ScriptSteps {
  const tell = m.toTell === null ? [] : [m.clicks.tell(m.toTell)];
  if (!m.me.wears(which)) {
    yield* m.send(...tell, ...m.clicks.wield(which));
    yield* m.send(...guaranteedInterface(m), m.clicks.capeEmote());
    return;
  }
  yield* m.send(...tell, ...guaranteedInterface(m), m.clicks.capeEmote());
}
