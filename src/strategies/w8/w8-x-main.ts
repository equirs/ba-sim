import { attackerScript, tile, type AttackerApi, type ScriptSteps } from "ba-sim";
import { fightWestThenDarkBow, type WestFight } from "ba-sim/utils/attacker";
import { TICK, waveTick, stopWhen } from "ba-sim/utils/basics";
import { chatCalls, heardChat, lateRunnerLeft, rpCalledBy, NUFF_CALL } from "ba-sim/utils/calls";
import { spawnedFrom } from "ba-sim/utils/penance";
import { capeToEnd, guaranteedInterface, holdWaveEndCheck } from "ba-sim/utils/wave-end";
import { RESERVE_STALL, RESERVE_WAIT } from "ba-sim/tiles";

const NUFF_CLICK = 30.0;
const SPECCED_SPAWN = 30.0;
const FIGHT: WestFight = {
  kind: "fighter",
  home: tile(16, 44),
  specs: [SPECCED_SPAWN],
  lastSpawn: 42.0,
  // far west, msb spec the 42s fighter from here
  darkBowTile: tile(17, 40),
  leaveForDarkBow: 39.0,
  latestLeave: 40.2,
  lastBow: "msb",
  // bow tag brings the 30s fighter closer for the spec
  tagFresh: (npc) => npc.kind === "fighter" && spawnedFrom(npc, SPECCED_SPAWN) && !spawnedFrom(npc, SPECCED_SPAWN + 6),
};
// around the west side of the west cannon so you don't pull rps, then along the south of the cannons
const WEST_SIDE = tile(20, 29);
// out of the 54s's los, next to its wait tile
const OUT_OF_SIGHT = tile(41, 30);
const FIFTY_FOUR_ON = 54.0;
const FIFTY_FOUR = 7;
// cape as the 54s spawns if the hopper has eggs, so they last from then and the call holds past 60.0
const CAPE = "woodcutting-cape";
// healer calls "72+" for a late end, cooking stalls longer and dupes more reds
const LATE_CAPE = "cooking-cape";
// last click that still holds the 60.6 call change, a later 54s would miss it
const LATEST_CAPE = 60.0;
// need a click to step to the stall tile before caping
const LATEST_STEP = LATEST_CAPE - TICK;

/**
 * Grab arrows, run up west side, kill fighters. Claw spec the 30s fighter, msb spec the 42s, then around the west
 * cannon and along the south to meet the 54s.
 * Once it's out and the hopper has eggs, woodcutting cape (cooking if healer calls late) and the guaranteed interface,
 * 60.0 at the latest. Force the wave end.
 */
export default attackerScript({
  id: "w8-x-main",
  name: "X main",
  role: "attacker",
  waves: [8],
  formats: ["DuoAtt"],
  *run(m) {
    m.keepCalling();
    // healer calls for Nuff's to hold the first call, so the spare food lands on the 30s
    const nuffDue = () => m.time >= NUFF_CLICK - TICK / 2 && heardChat(m, NUFF_CALL, { role: "healer" });
    if (yield* stopWhen(nuffDue, fightWestThenDarkBow(m, FIGHT))) {
      if (m.me.canStall("nuffs-study")) {
        yield* m.stall("nuffs-study");
        m.note("studied Nuff's");
      }
      yield* fightWestThenDarkBow(m, FIGHT, true);
    }
    yield* m.walkTo(WEST_SIDE);
    yield* m.startWalking(OUT_OF_SIGHT);
    yield* m.send(...m.clicks.wield(CAPE), ...m.clicks.again());
    // cooking cape on as soon as the wave looks late. step onto the 54s's los tile as it spawns, even if you're running
    // late and further away
    const toWear = () => lateEnd(m) && !m.me.wears(LATE_CAPE);
    const stepNow = () => m.tick + m.previewLandings(m.clicks.walk(RESERVE_WAIT)).length >= waveTick(FIFTY_FOUR_ON);
    yield* m.waitUntil(() => toWear() || stepNow(), Infinity);
    if (toWear() && !stepNow()) {
      yield* m.send(...m.clicks.wield(LATE_CAPE), ...m.clicks.again());
      yield* m.waitUntil(stepNow, Infinity);
    }
    // equip and step on the same tick
    yield* m.send(...(toWear() ? m.clicks.wield(LATE_CAPE) : []), m.clicks.walk(RESERVE_WAIT));
    yield* m.waitUntilOn(RESERVE_WAIT);
    const spawned = () => m.game.healer(FIFTY_FOUR) !== undefined || m.time >= LATEST_STEP - TICK / 2;
    yield* m.waitUntil(() => spawned() || toWear(), Infinity);
    if (toWear() && !spawned()) {
      yield* m.send(...m.clicks.wield(LATE_CAPE));
      yield* m.waitUntil(spawned, Infinity);
    }
    // if it looks late as the 54s spawns, equip the cape with the step
    const eggsReady = eggsLoaded(m);
    yield* m.send(...(toWear() ? m.clicks.wield(LATE_CAPE) : []), m.clicks.walk(RESERVE_STALL));
    if (!eggsReady) {
      yield* waitForEggs(m);
    }
    // healer needs the stall, but an interface after it would delay a late runner's spawn
    yield* capeToEnd(m, ...(lateRunnerLeft(m) ? [] : guaranteedInterface(m)));
    yield* holdWaveEndCheck(m);
  },
});

const LATE_END = 72;

/**
 * Whether 69.0 is out of reach: healer called a later end, or 2a called "rp me" for a 30s or 36s west of the cannon.
 */
function lateEnd(m: AttackerApi): boolean {
  const called = chatCalls(m, /\+$/).some(({ text }) => Number(text.slice(0, -1)) >= LATE_END);
  return called || rpCalledBy(m, "attacker");
}

function eggsLoaded(m: AttackerApi): boolean {
  return m.game.eggsLoaded("red") + m.game.eggsLoaded("green") > 0;
}

/**
 * Wait for coll to load, eggs loaded during the stall don't come out until it ends. If there are none, wait until the
 * last click that holds the call change.
 */
function* waitForEggs(m: AttackerApi): ScriptSteps {
  const lastClick = () => m.time >= LATEST_CAPE - TICK / 2;
  yield* m.waitUntil(() => eggsLoaded(m) || lastClick(), Infinity);
  // eggs can be shot a tick after loading, a stall before then holds them too
  if (!lastClick()) {
    yield* m.wait();
  }
}
