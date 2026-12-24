import { attackerScript, tile, type AttackerApi } from "ba-sim";
import { fightWestThenDarkBow, type WestFight } from "ba-sim/utils/attacker";
import { TICK, waveTick, stopWhen } from "ba-sim/utils/basics";
import { chatCalls, heardChat, lateRunnerLeft, rpCalledBy } from "ba-sim/utils/calls";
import { spawnedFrom } from "ba-sim/utils/penance";
import { capeToEnd, guaranteedInterface, holdWaveEndCheck } from "ba-sim/utils/wave-end";

const NUFF_CALL = "nuff";
const NUFF_CLICK = 30.0;
// the fighter the main claw specs spawns then
const SPECCED_SPAWN = 30.0;
const FIGHT: WestFight = {
  kind: "fighter",
  home: tile(16, 44),
  specs: [SPECCED_SPAWN],
  lastSpawn: 42.0,
  // far west, where the main magic shortbow specs the 42s fighter
  darkBowTile: tile(17, 40),
  leaveForDarkBow: 39.0,
  latestLeave: 40.2,
  lastBow: "msb",
  // a bow shot brings the 30s fighter closer before its spec
  tagFresh: (npc) => npc.kind === "fighter" && spawnedFrom(npc, SPECCED_SPAWN) && !spawnedFrom(npc, SPECCED_SPAWN + 6),
};
// around the west side of the west cannon, so the main doesn't pull rps, then along the south of the cannons
const WEST_SIDE = tile(20, 29);
// out of the 54s spawn's sight beside its wait tile
const OUT_OF_SIGHT = tile(41, 30);
// in the 54s spawn's sight, reached on 54.0
const FIFTY_FOUR_WAIT = tile(43, 30);
const FIFTY_FOUR_ON = 54.0;
const FIFTY_FOUR = 7;
// a step south-west once the 54s spawns
const STALL_TILE = tile(42, 29);
// the cape's stall starts on the spawn, so the shooters' reds last from then, and holds the call past 60.0
const CAPE = "woodcutting-cape";
// the healer player's "72+" means a later end, so the cooking cape's longer stall dupes more reds
const LATE_CAPE = "cooking-cape";
const LATE_END = 72;
// a click by then still holds the 60.6 call change, which a later 54s would miss
const LATEST_CAPE = 60.0;

/**
 * Wave 8 X. Takes arrows and runs up the west side, killing fighters out of the healers' sight in the first call. Claw
 * specs the 30s fighter and magic shortbow specs the 42s, then goes around the west cannon and along the south to meet the
 * 54s spawn. Stalls with the woodcutting cape, or the cooking cape on the healer player's late call, and the guaranteed
 * interface from the spawn, and forces the wave end on the
 * last death.
 */
export default attackerScript({
  id: "w8-x-main",
  name: "X main",
  role: "attacker",
  waves: [8],
  formats: ["DuoAtt"],
  *run(m) {
    m.keepCalling();
    // the healer player's call for Nuff's holds the first call, so its spare food lands on the 30s
    const nuffDue = () => m.time >= NUFF_CLICK - TICK / 2 && heardChat(m, NUFF_CALL, { role: "healer" });
    if (yield* stopWhen(nuffDue, fightWestThenDarkBow(m, FIGHT))) {
      if (m.me.canStall("nuffs-study")) {
        yield* m.stall("nuffs-study");
        m.note("studied Nuff's");
      }
      yield* fightWestThenDarkBow(m, FIGHT, true);
    }
    yield* m.walkTo(WEST_SIDE);
    yield* m.send(m.clicks.walk(OUT_OF_SIGHT));
    yield* m.send(...m.clicks.wield(CAPE), ...m.clicks.again());
    // the cooking cape goes on as soon as the wave looks late. The step lands on the 54s spawn's sight tile as it spawns,
    // also from further off when the main runs late
    const toWear = () => lateEnd(m) && !m.me.wears(LATE_CAPE);
    const stepNow = () => m.tick + m.previewLandings(m.clicks.walk(FIFTY_FOUR_WAIT)).length >= waveTick(FIFTY_FOUR_ON);
    yield* m.waitUntil(() => toWear() || stepNow(), Infinity);
    if (toWear() && !stepNow()) {
      yield* m.send(...m.clicks.wield(LATE_CAPE), ...m.clicks.again());
      yield* m.waitUntil(stepNow, Infinity);
    }
    // a wield with the step keeps the step's tick
    yield* m.send(...(toWear() ? m.clicks.wield(LATE_CAPE) : []), m.clicks.walk(FIFTY_FOUR_WAIT));
    yield* m.waitUntilOn(FIFTY_FOUR_WAIT);
    const spawned = () => m.game.healer(FIFTY_FOUR) !== undefined || m.time >= LATEST_CAPE - TICK / 2;
    yield* m.waitUntil(() => spawned() || toWear(), Infinity);
    if (toWear() && !spawned()) {
      yield* m.send(...m.clicks.wield(LATE_CAPE));
      yield* m.waitUntil(spawned, Infinity);
    }
    // a late sign on the spawn's tick puts the cape on with the step
    yield* m.send(...(toWear() ? m.clicks.wield(LATE_CAPE) : []), m.clicks.walk(STALL_TILE));
    // the healer needs the cape's stall, but an interface after it would hold back a late runner's spawn
    yield* capeToEnd(m, ...(lateRunnerLeft(m) ? [] : guaranteedInterface(m)));
    yield* holdWaveEndCheck(m);
  },
});

/**
 * Returns whether the wave can't end by 69.0. The healer player called a later end, or the 2nd attacker called "rp me"
 * for a 30s or 36s west of the cannon.
 */
function lateEnd(m: AttackerApi): boolean {
  const called = chatCalls(m, /\+$/).some(({ text }) => Number(text.slice(0, -1)) >= LATE_END);
  return called || rpCalledBy(m, "attacker");
}
