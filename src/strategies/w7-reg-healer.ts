import {
  chebyshev,
  healerScript,
  sameTile,
  tile,
  type Command,
  type HealerApi,
  type HealerView,
  type PoisonFood,
  type ScriptSteps,
  type Tile,
} from "ba-sim";
import {
  deathAfter,
  deathTick,
  callNarnias,
  narniaRps,
  eachTick,
  feedRegFirstCall,
  feedRegSecondCall,
  feedUpTo,
  healersOut,
  poisonEstimate,
  restockCalledFood,
  restockRegLastCall,
  type RegCode,
} from "ba-sim/strats";
import { HEALER_DISPENSER } from "ba-sim/tiles";

// from the user's recording
const BY_THE_TRAP = tile(46, 36);
// Closer to the healer spawn for its first foods, east of the arena's middle (user). A healer spawning beside the player
// sprays them at once, and a 48s then has no runner in range to relure from: from here it stayed on the defender in 69
// of 100 seeds (60 from beside the spawn).
const OFF_THE_SPAWN = tile(45, 42);
const REG_CODE: RegCode = {
  nearSpawn: BY_THE_TRAP,
  // the 12s comes to the player here (user)
  twelveFrom: tile(45, 41),
  spawnSide: OFF_THE_SPAWN,
  atSpawn: OFF_THE_SPAWN,
  fortyTwoRp: 48.0,
  // a 48s at 54.0 gets its food before a late restock (user)
  waitForReserveBy: 54.0,
  rpCallsBy: 75.0,
};
// where the 48s sticks while it follows the defender on (40,33), which penance can't reach (user)
const FORTY_EIGHT_SPOT = tile(43, 33);
const BY_THE_CUBBY = tile(45, 33);
const LURED_REACH = 3;
const RESTOCKED = 14;
const FORTY_TWO = 5;
const FORTY_EIGHT = 6;
const SIXTY = 7;
// how many ticks later than the 60s a 42s or 48s may die before the spam stops for it
const LATE_BY = 3;
// how far off the run back the player goes for a stray
const DETOUR_REACH = 4;
// how long the player goes after one before running on
const DETOUR_SECONDS = 3.0;
const RUN_BACK_LIMIT = 60;
// the run back goes up the east side of the east cannon (40,34), not past its west side (user)
const EAST_OF_CANNON = tile(43, 31);
const WEST_OF_CANNON_X = 40;
const CANNON_ROWS = { from: 26, to: 38 };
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

// a 48s this far north is past the east cannon, not on its spot east of it
const NORTH_OF_CANNON_Y = 36;

function northOfTheCannon(h: HealerApi): boolean {
  const fortyEight = h.game.healers.find(({ id, dying }) => id === FORTY_EIGHT && !dying);
  return fortyEight !== undefined && fortyEight.position.y >= NORTH_OF_CANNON_Y;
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
  yield* runBackToTheFortyEight(h);
  const call = yield* h.hearCall();
  // The spam stops early for an earlier healer that poison kills well after the 60s, e.g. a wandered 6s, unless 75.0 is
  // still on: then red splash may finish the 48s (user).
  const cutShort = () => outlivesSixty(h) && !seventyFiveOn(h);
  // With a narnia rp, the 60s gets only what it needs to die as late as the narnia rp will, since more reds come (user)
  const done = () => (narniaRps(h, GOAL_END).length > 0 ? sixtyDiesBeforeNarnia(h) : cutShort());
  yield* feedUpTo(h, SIXTY, h.me.count(call), () => (done() ? -Infinity : Infinity));
  yield* killLateHealers(h);
}

// whether poison kills the 60s by the time the narnia rps die once the player runs to them and feeds them
function sixtyDiesBeforeNarnia(h: HealerApi): boolean {
  const run = (at: Tile) => Math.ceil(chebyshev(h.me.position, at) / 2);
  const narniaEnd = Math.max(
    ...narniaRps(h, GOAL_END).map((healer) => deathAfter(healer, 1, h.game.tick, run(healer.position))),
  );
  return (deathsOf(h).get(SIXTY) ?? -Infinity) <= narniaEnd;
}

// whether the 60s, with the rest of the food, and the 42s, by poison, can die by 75.0
function seventyFiveOn(h: HealerApi): boolean {
  const sixty = h.game.healers.find(({ id, dying }) => id === SIXTY && !dying);
  const call = h.heard;
  const foods = call === null ? 0 : h.me.count(call);
  const sixtyDies = sixty === undefined || deathAfter(sixty, foods, h.game.tick) <= GOAL_END;
  return sixtyDies && (deathsOf(h).get(FORTY_TWO) ?? 0) <= GOAL_END;
}

function deathsOf(h: HealerApi): Map<number, number> {
  const living = h.game.healers.filter(({ dying }) => !dying);
  return new Map(living.map((healer) => [healer.id, deathTick(poisonEstimate(healer), h.game.tick)]));
}

function outlivesSixty(h: HealerApi): boolean {
  const deaths = deathsOf(h);
  const sixty = deaths.get(SIXTY);
  return sixty !== undefined && [...deaths].some(([id, death]) => id !== SIXTY && death > sixty + LATE_BY);
}

// an earlier healer near the player that poison won't kill by 75.0, e.g. one that wandered off, not rp'd on this run
function strayNearby(h: HealerApi, rpd: ReadonlySet<number>): HealerView | undefined {
  const deaths = deathsOf(h);
  return h.game.healers.find(
    ({ id, dying, position }) =>
      !dying &&
      id <= FORTY_TWO &&
      !rpd.has(id) &&
      chebyshev(position, h.me.position) <= DETOUR_REACH &&
      (deaths.get(id) ?? 0) > GOAL_END,
  );
}

/**
 * Runs from the dispenser to the 48s for its food, or to the cubby without a lured 48s. A stray healer near the way gets
 * its rp first, since it may have wandered somewhere far by the time the 48s and 60s are dead (user). One rp each, so
 * the 60s's spam isn't spent on them (user). A 48s lured north of the cannon takes red eggs instead, so it gets no food,
 * as in a narnia wave, where the food goes to the narnia rp (user).
 */
function* runBackToTheFortyEight(h: HealerApi): ScriptSteps {
  const foodsOnIt = () => h.game.healers.find(({ id }) => id === FORTY_EIGHT)?.foodsEaten ?? 0;
  const before = foodsOnIt();
  const feedsIt = () => lured(h) && !northOfTheCannon(h) && narniaRps(h, GOAL_END).length === 0;
  const done = () => foodsOnIt() > before || (!feedsIt() && sameTile(h.me.position, BY_THE_CUBBY));
  const rpd = new Set<number>();
  let clicked = false;
  for (let tick = 0; tick < RUN_BACK_LIMIT && !done(); tick++) {
    const stray = strayNearby(h, rpd);
    if (stray === undefined) {
      clicked = yield* towardTheFortyEight(h, clicked, feedsIt());
    } else {
      h.note("rp'd a stray on the run back");
      rpd.add(stray.id);
      yield* feedUpTo(h, stray.id, 1, h.time + DETOUR_SECONDS);
      clicked = false;
    }
  }
}

// A tick toward a lured 48s's food, clicked once since the path follows a moving healer, or toward the cubby. Returns
// whether the feed was clicked.
function* towardTheFortyEight(h: HealerApi, clicked: boolean, feedsIt: boolean): ScriptSteps<boolean> {
  const goal = feedsIt ? h.clicks.feed(FORTY_EIGHT, yield* h.hearCall()) : h.clicks.walk(BY_THE_CUBBY);
  const command = viaTheEastSide(h, goal);
  if (command.type === "interact") {
    yield* clicked && !h.me.idle ? h.wait() : h.send(command);
    return true;
  }
  const heading = h.me.destination !== null && command.type === "walk" && sameTile(h.me.destination, command.target);
  yield* heading ? h.wait() : h.send(command);
  return false;
}

function westOfTheCannon({ x, y }: Tile): boolean {
  return x < WEST_OF_CANNON_X && y >= CANNON_ROWS.from && y <= CANNON_ROWS.to;
}

// the command, or a walk to the east side of the east cannon while the command's path runs up its west side (user)
function viaTheEastSide(h: HealerApi, command: Command): Command {
  const south = h.me.position.y < EAST_OF_CANNON.y;
  return south && h.previewSteps(command).some(westOfTheCannon) ? h.clicks.walk(EAST_OF_CANNON) : command;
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

function* secondAndLastCalls(h: HealerApi): ScriptSteps {
  const secondCall = yield* feedRegSecondCall(h, REG_CODE);
  yield* playLastCall(h, secondCall);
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
    // a heads up for the team once an rp goes narnia, e.g. "6s narnia" (user)
    const callNarnia = callNarnias(h, GOAL_END);
    yield* eachTick(callNarnia, secondAndLastCalls(h));
  },
});
