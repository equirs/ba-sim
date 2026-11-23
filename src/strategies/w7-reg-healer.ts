import {
  chebyshev,
  healerScript,
  sameTile,
  tile,
  type HealerApi,
  type HealerView,
  type PoisonFood,
  type ScriptSteps,
} from "ba-sim";
import {
  deathTick,
  eachTick,
  feedRegFirstCall,
  feedRegSecondCall,
  feedUpTo,
  feedWithOneClick,
  healersOut,
  poisonEstimate,
  restockCalledFood,
  restockRegLastCall,
  type RegCode,
} from "ba-sim/strats";
import { HEALER_DISPENSER } from "ba-sim/tiles";

// from the user's recording
const BY_THE_TRAP = tile(46, 36);
const REG_CODE: RegCode = {
  nearSpawn: BY_THE_TRAP,
  twelveFrom: tile(45, 41),
  // A 48s that targets a player beside the spawn sprays them at once, then has no runner in range to relure from.
  // Waiting off the spawn left the 48s on the defender more often (69 vs 60 of 100 seeds).
  atSpawn: tile(45, 42),
  fortyTwoRp: 48.0,
};
// where the 48s sticks while it follows the defender on (40,33), which penance can't reach (user)
const FORTY_EIGHT_SPOT = tile(43, 33);
const BY_THE_CUBBY = tile(45, 33);
const LURED_REACH = 3;
const RESTOCKED = 14;
const FORTY_EIGHT = 6;
const SIXTY = 7;
// the end the main stalls for, unless the healer player warns them it's late (user)
const GOAL_END = Math.round(75.0 / 0.6);
// a rough estimate of a late end, typical for this code (user)
const LATE_CALL = "81+";
// when the healer player judges the end, which the main reads before its cape on 61.8
const LATE_CALL_AT = 60.6;
const TICK = 0.6;

// the living healer that poison kills last, from health bars
function lastToDie(h: HealerApi): HealerView | undefined {
  const deaths = new Map(
    h.game.healers
      .filter(({ dying }) => !dying)
      .map((healer) => [healer, deathTick(poisonEstimate(healer), h.game.tick)]),
  );
  return [...deaths.keys()].sort((a, b) => deaths.get(b)! - deaths.get(a)!)[0];
}

function lured(h: HealerApi): boolean {
  return h.game.healers.some(
    ({ id, dying, position }) => id === FORTY_EIGHT && !dying && chebyshev(position, FORTY_EIGHT_SPOT) <= LURED_REACH,
  );
}

/**
 * Types a rough late end for the main as the last call comes: when the restock is late, the 48s unlured, or an earlier
 * healer won't die to poison by 75.0. A late spawn's call already told them (user).
 */
function callIfLate(h: HealerApi): void {
  const warned = h.chatMessages.some(({ role, text }) => role === "healer" && text.endsWith("sp"));
  const outlives = (healer: HealerView) =>
    healer.id < FORTY_EIGHT && deathTick(poisonEstimate(healer), h.game.tick) > GOAL_END;
  const restockLate = !sameTile(h.me.position, HEALER_DISPENSER);
  const late = restockLate || !lured(h) || h.game.healers.some((healer) => !healer.dying && outlives(healer));
  if (late && !warned) {
    h.chat(LATE_CALL);
  }
}

// restocks and plays the last call, calling a late end in time for the main's cape on 61.8
function* playLastCall(h: HealerApi, secondCall: PoisonFood): ScriptSteps {
  let judged = false;
  const judge = () => {
    if (!judged && h.time >= LATE_CALL_AT - TICK / 2) {
      judged = true;
      callIfLate(h);
    }
  };
  yield* eachTick(judge, restockThenFeed(h, secondCall));
}

function* restockThenFeed(h: HealerApi, secondCall: PoisonFood): ScriptSteps {
  yield* restockRegLastCall(h, secondCall, REG_CODE);
  yield* feedLastCall(h);
}

/**
 * The last call, 0-0-0-0-0 - 1 - spam: 1 food on the 48s, then the 60s until it dies (user). Red splash usually
 * finishes the 48s by 75.0, so food left after the 60s goes to whichever healer poison kills last. A 48s the defender
 * didn't relure waits until then, since chasing it costs the 60s's spam.
 */
function* feedLastCall(h: HealerApi): ScriptSteps {
  yield* h.send(h.clicks.walk(BY_THE_CUBBY));
  yield* feedWithOneClick(h, FORTY_EIGHT, 1, () => (lured(h) ? Infinity : -Infinity));
  const call = yield* h.hearCall();
  yield* feedUpTo(h, SIXTY, h.me.count(call));
  yield* killLateHealers(h);
}

/**
 * Feeds a food at a time to the healer that poison kills last, until every healer is dead. With none of the call's food
 * left, e.g. in a late wave's next call, the player restocks it.
 */
function* killLateHealers(h: HealerApi): ScriptSteps {
  while (healersOut(h) < h.game.healersTotal || h.game.healers.some(({ dying }) => !dying)) {
    const call = yield* h.hearCall();
    const target = lastToDie(h);
    const tick = h.game.tick;
    if (h.me.count(call) === 0) {
      yield* h.walkTo(HEALER_DISPENSER);
      yield* restockCalledFood(h, RESTOCKED);
    } else if (target !== undefined) {
      yield* feedUpTo(h, target.id, 1);
    }
    // e.g. a call change ends the feed at once
    if (h.game.tick === tick) {
      yield* h.wait();
    }
  }
}

/**
 * The healer's half of W7 reg, with the code 2(18) - 5(27) - 1 - 1 // 1(33) - 0 - 1(33) - 1 - 5(48) - 1 // 0-0-0-0-0 -
 * 1 - spam. It alchs the horn before stocking, which leaves room for 14 of the last call's food after the restock.
 */
export default healerScript({
  id: "w7-reg-healer",
  name: "W7 reg healer",
  role: "healer",
  waves: [7],
  *run(h) {
    h.keepCalling();
    yield* h.send(h.clicks.walk(HEALER_DISPENSER));
    yield* h.alchHorn();
    yield* h.waitUntilTime(1.2);
    yield* h.stockPoison();
    yield* h.send(h.clicks.walk(BY_THE_TRAP));
    yield* feedRegFirstCall(h, REG_CODE);
    const secondCall = yield* feedRegSecondCall(h, REG_CODE);
    yield* playLastCall(h, secondCall);
  },
});
