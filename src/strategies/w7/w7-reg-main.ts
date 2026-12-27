import {
  attackerScript,
  tile,
  type HealerView,
  type AttackerApi,
  type StallName,
  type ScriptSteps,
  type Tile,
} from "ba-sim";
import { cleanUpFrom, fightWestThenDarkBow, type WestFight } from "ba-sim/utils/attacker";
import { chebyshev, waveTick, stopWhen } from "ba-sim/utils/basics";
import { fightOrBringRps, heardChat, type RpLures } from "ba-sim/utils/calls";
import { narniaCalled, narniaRps } from "ba-sim/utils/healer";
import { deathTickAfter, spawnedFrom } from "ba-sim/utils/penance";
import {
  capeToEnd,
  capeWithGuaranteedInterface,
  guaranteedInterface,
  holdWaveEndCheck,
  heldCapes,
} from "ba-sim/utils/wave-end";
import { RESERVE_STALL, RESERVE_WAIT } from "ba-sim/tiles";
import { STALL_TICKS } from "ba-sim/mechanics";

const SPECCED_SPAWNS = [30.0, 36.0];
const FIGHT: WestFight = {
  kind: "fighter",
  home: tile(16, 44),
  specs: SPECCED_SPAWNS,
  lastSpawn: 42.0,
  darkBowTile: tile(26, 38),
  leaveForDarkBow: 37.2,
  // must leave by now to make the dark bow tile by 42.0
  latestLeave: 39.0,
  // bow tag brings the 30s fighter closer for the spec
  tagFresh: (npc) =>
    npc.kind === "fighter" && spawnedFrom(npc, SPECCED_SPAWNS[0]!) && !spawnedFrom(npc, SPECCED_SPAWNS[1]!),
};
const CANNON_SIDE = tile(37, 31);
// best place to wait for the 60s
const TOWARD_SIXTY_WAIT = tile(36, 32);
const TO_SIXTY_WAIT = 52.8;
// out of relure range, so the 48s doesn't lure on you
const OUT_OF_RELURE_RANGE = tile(41, 30);
// 2 ticks from here to the wait tile, arrive on 60.0
const STEP_TO_SIXTY_WAIT = 58.8;
// last healer, spawns at 60.0
const SIXTY_HEALER = 7;
const GOAL_END = waveTick(75.0);
const RP_LURES: RpLures = { from: 30.0, byTick: GOAL_END, until: TO_SIXTY_WAIT };
type Cape = "woodcutting-cape" | "cooking-cape";

/**
 * Grab arrows, run up west side, fighters first. Claw spec 30s and 36s fighters, dark bow the 42s (2a finishes it if
 * needed).
 * Wait by the cannon for the 60s, woodcutting cape, force the wave end.
 * If an rp healer follows you from 30.0, pull it to the cannon and let 2a handle the rest.
 */
export default attackerScript({
  id: "w7-reg-main",
  name: "Reg main",
  role: "attacker",
  waves: [7],
  formats: ["DuoAtt"],
  *run(m) {
    m.keepCalling();
    if (!(yield* fightOrBringRps(m, RP_LURES, (resumed) => fightWestThenDarkBow(m, FIGHT, resumed)))) {
      yield* m.walkTo(CANNON_SIDE);
      // can reach anything that wandered up from the south
      yield* cleanUpFrom(m, CANNON_SIDE, TO_SIXTY_WAIT);
      yield* m.waitUntilTime(TO_SIXTY_WAIT);
      yield* m.walkTo(TOWARD_SIXTY_WAIT);
    }
    yield* m.walkTo(OUT_OF_RELURE_RANGE);
    yield* m.waitUntilTime(STEP_TO_SIXTY_WAIT);
    yield* m.walkTo(RESERVE_WAIT);
    yield* m.waitUntil(() => m.game.healer(SIXTY_HEALER) !== undefined, Infinity);
    // takes a tick to react to the spawn
    yield* m.wait();
    yield* m.startWalking(RESERVE_STALL);
    // Wait for the 60s so the cape can't delay its spawn. Always cape even if a late spawn was called, skipping it ends
    // later.
    yield* capeForTheEnd(m);
    yield* holdWithSecondCape(m);
  },
});

/**
 * Cape for the late call. The guaranteed interface holds the check after the cape, so emote a tick before 62.4 for a
 * 75.0 end.
 */
function* capeForTheEnd(m: AttackerApi): ScriptSteps {
  const late = lateCall(m);
  const cape = capeFor(m, late);
  if (late !== null) {
    m.note(`late ${late}: ${cape}`);
  }
  yield* capeWithGuaranteedInterface(m, cape);
}

type Late = "spawn" | "end" | null;

// healer's late call: a late reserve like "54sp", or a rough end like "81+"
function lateCall(m: AttackerApi): Late {
  if (heardChat(m, /sp$/, { role: "healer" })) {
    return "spawn";
  }
  return heardChat(m, /\+$/, { role: "healer" }) ? "end" : null;
}

const ON_TIME_CAPE: Cape = "woodcutting-cape";
const LATE_SPAWN_CAPE: Cape = "cooking-cape";

/**
 * Which cape to use: cooking after a late spawn call for more red time, otherwise woodcutting, which can still make
 * 75.0.
 * Cooking after "81+" or achievement after a late spawn both did worse.
 */
function capeFor(m: AttackerApi, late: Late): Cape {
  // narnia means a late end, gives more time for reds
  const longer = late === "spawn" || narniaCalled(m);
  return longer && m.me.canStall(LATE_SPAWN_CAPE) ? LATE_SPAWN_CAPE : ON_TIME_CAPE;
}

/**
 * Hold the check. If there's a narnia, cape again once coll reloads after the first stall, so reds keep hitting the 60s
 * while healer goes for the narnia.
 */
function* holdWithSecondCape(m: AttackerApi): ScriptSteps {
  let emptied = false;
  const reloaded = () => {
    const stalled = m.game.stallEndsOn !== null && m.game.stallEndsOn > m.game.tick;
    emptied ||= !stalled && m.game.eggsLoaded("red") === 0;
    return emptied && m.game.eggsLoaded("red") > 0 && narniaRps(m, GOAL_END).length > 0;
  };
  if (!(yield* stopWhen(reloaded, holdWaveEndCheck(m)))) {
    return;
  }
  const cape = secondCape(m);
  if (cape !== undefined) {
    m.note(`second cape: ${cape}`);
    // wear the cape a tick before emoting
    yield* m.wearForStall(cape, m.clicks.closeInterface());
    while (m.me.interfacesUp > 0) {
      yield* m.send(m.clicks.closeInterface());
    }
    // use the guaranteed interface too, since the cape ends before the last death
    yield* capeToEnd(m, ...guaranteedInterface(m));
  }
  yield* holdWaveEndCheck(m);
}

// Longest cape you have that finishes by the rough wave end, stalling past the last death holds it back. None if the
// end is too close.
function secondCape(m: AttackerApi): StallName | undefined {
  const ticks = roughEnd(m) - m.game.tick;
  return heldCapes(m)
    .filter((name) => name !== m.me.capeStall && STALL_TICKS[name] <= ticks)
    .at(-1);
}

// how many foods a narnia might need
const SPAM_FOODS = [1, 2, 3, 4, 5, 6, 7, 8];

// Guess the wave end: healer runs to each narnia and spams it until it dies. Errs on the early side.
function roughEnd(m: AttackerApi): number {
  const healerPlayer = m.game.players("healer")[0]?.position ?? m.me.position;
  const run = (at: Tile) => Math.ceil(chebyshev(healerPlayer, at) / 2);
  const spammed = (healer: HealerView) =>
    Math.min(...SPAM_FOODS.map((foods) => deathTickAfter(healer, foods, m.game.tick, run(healer.position))));
  return Math.max(m.game.tick, ...narniaRps(m, GOAL_END).map(spammed));
}
