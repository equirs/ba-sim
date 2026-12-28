import {
  healerScript,
  tile,
  type Command,
  type HealerApi,
  type HealerView,
  type PoisonFood,
  type ScriptSteps,
  type Tile,
} from "ba-sim";
import { chebyshev, sameTile, TICK, waveTick, eachTick } from "ba-sim/utils/basics";
import { heardChat } from "ba-sim/utils/calls";
import {
  callNarnias,
  feedRegFirstCall,
  feedRegSecondCall,
  feedUpTo,
  killLateHealers,
  narniaRps,
  restockRegLastCall,
  stockFirstCall,
  type AfterFirstCall,
  type RegCode,
} from "ba-sim/utils/healer";
import {
  deathTickAfter,
  deathTick,
  foodsEaten,
  isLiving,
  livingHealer,
  poisonEstimate,
  poisonTracker,
  type PoisonTracker,
  expectFood,
} from "ba-sim/utils/penance";
import { EAST_OF_CANNON, HEALER_DISPENSER, SPAWN_MEET } from "ba-sim/tiles";
import { W7_REG_FOODS } from "ba-sim/presets";

/**
 * 2(18) - 5(27) - 1 - 1 // 1(33) - 0 - 1(33) - 1 - 5(48) - 1 // 0-0-0-0-0 - 1 - spam.
 * Alch the horn before stocking to fit 14 last call foods after the restock.
 */
export default healerScript({
  id: "w7-reg-healer",
  name: "Reg healer",
  role: "healer",
  waves: [7],
  formats: ["DuoAtt"],
  codes: [
    {
      text: "W7 alch reg (42 48 60)\n2(18) 5(27) 1 1\n1(33) 0 1(33) 1 5(48) 1\n14-14 restock\n0 0 0 0 0 1 spam",
      end: 75.0,
    },
  ],
  *run(h) {
    expectFood(h, W7_REG_FOODS);
    h.keepCalling();
    const tracker = poisonTracker();
    yield* eachTick(() => tracker.update(h.game.tick, h.game.healers), playWave(h, tracker));
  },
});

// Feed the first foods closer to the spawn. Healers that spawn next to you spray right away, and from here a 48s has no
// runner in range to relure on, so it stays on def more often.
const OFF_THE_SPAWN = tile(45, 42);
const REG_CODE: RegCode = {
  twelveFrom: SPAWN_MEET,
  fortyTwoFrom: SPAWN_MEET,
  fortyEightFrom: SPAWN_MEET,
  spawnSide: OFF_THE_SPAWN,
  atSpawn: OFF_THE_SPAWN,
  fortyTwoRp: 48.0,
  // if the 48s comes at 54.0, feed it before a late restock
  waitForReserveBy: 54.0,
  rpCallsBy: 75.0,
};
// main stalls for this end unless you call a later one
const GOAL_END = waveTick(75.0);

function* playWave(h: HealerApi, tracker: PoisonTracker): ScriptSteps {
  yield* stockFirstCall(h, 0, { alch: true });
  const firstCall = yield* feedRegFirstCall(h, REG_CODE);
  // call narnias for the team, e.g. "6s narnia"
  const callNarnia = callNarnias(h, GOAL_END);
  yield* eachTick(callNarnia, secondAndLastCalls(h, { firstCall, tracker }));
}

function* secondAndLastCalls(h: HealerApi, after: AfterFirstCall): ScriptSteps {
  const secondCall = yield* feedRegSecondCall(h, REG_CODE, after);
  yield* playLastCall(h, secondCall);
}

// decide on the end here, main reads it before caping at 61.8
const LATE_CALL_AT = 60.6;

// restock and play the last call. if it'll be late, call it before main's 61.8 cape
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

const [FORTY_TWO, FORTY_EIGHT, SIXTY] = [5, 6, 7];
// rough late end, typical for this code
const LATE_CALL = "81+";

/**
 * Type a rough late end as the last call starts if the restock is late, the 48s is in view and unlured, or an earlier
 * healer won't die by 75.0. No need if you already called a late spawn.
 */
function callIfLate(h: HealerApi): void {
  const warned = heardChat(h, /sp$/, { role: "healer" });
  const outlives = (healer: HealerView) =>
    healer.id < FORTY_EIGHT && deathTick(poisonEstimate(healer), h.game.tick) > GOAL_END;
  const restockLate = !sameTile(h.me.position, HEALER_DISPENSER);
  // can't see the 48s's spot from the dispenser
  const unlured = isLiving(h, FORTY_EIGHT) && !lured(h);
  const late = restockLate || unlured || h.game.healers.some((healer) => !healer.dying && outlives(healer));
  if (late && !warned) {
    h.chat(LATE_CALL);
  }
}

// 48s gets stuck here if it's on def at (40,33)
const FORTY_EIGHT_SPOT = tile(43, 33);
const LURED_REACH = 3;

function lured(h: HealerApi): boolean {
  return h.game.healers.some(
    ({ id, dying, position }) => id === FORTY_EIGHT && !dying && chebyshev(position, FORTY_EIGHT_SPOT) <= LURED_REACH,
  );
}

function* restockThenFeed(h: HealerApi, secondCall: PoisonFood): ScriptSteps {
  yield* restockRegLastCall(h, secondCall, REG_CODE);
  yield* feedLastCall(h);
}

/**
 * 0-0-0-0-0 - 1 - spam: 1 on the 48s, spam the 60s until it dies, then whoever poison kills last.
 * Splash usually finishes the 48s by 75.0. If def didn't relure it, leave it for last, chasing it costs too much of the
 * 60s spam.
 */
function* feedLastCall(h: HealerApi): ScriptSteps {
  yield* runBackToTheFortyEight(h);
  const call = yield* h.hearCall();
  // stop early if an earlier healer will die well after the 60s, e.g. a 6s that wandered off. unless 75.0 is still on,
  // then splash may finish the 48s
  const cutShort = () => outlivesSixty(h) && !seventyFiveOn(h);
  // if there's a narnia, only feed the 60s enough to die by the time the narnia does, more reds are coming
  const done = () => (narniaRps(h, GOAL_END).length > 0 ? sixtyDiesBeforeNarnia(h) : cutShort());
  yield* feedUpTo(h, SIXTY, h.me.count(call), { deadline: () => (done() ? -Infinity : Infinity) });
  yield* killLateHealers(h);
}

const BY_THE_CUBBY = tile(45, 33);
// how long to chase one before moving on
const DETOUR_SECONDS = 3.0;
const RUN_BACK_LIMIT = 60;

/**
 * Run from the dispenser to feed the 48s, or to the cubby if it isn't lured. Rp a stray first if it's near the path, it
 * may be gone later. Only 1 rp each to save food for the 60s.
 * Skip the 48s if it's north of the cannon (gets reds instead) or if there's a narnia (needs the food).
 */
function* runBackToTheFortyEight(h: HealerApi): ScriptSteps {
  const foodsOnIt = () => foodsEaten(h, FORTY_EIGHT);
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
      yield* feedUpTo(h, stray.id, 1, { deadline: h.time + DETOUR_SECONDS });
      clicked = false;
    }
  }
}

// a 48s this far north is past the east cannon, not on its spot
const NORTH_OF_CANNON_Y = 36;

function northOfTheCannon(h: HealerApi): boolean {
  const fortyEight = livingHealer(h, FORTY_EIGHT);
  return fortyEight !== undefined && fortyEight.position.y >= NORTH_OF_CANNON_Y;
}

// how far to go off the path for a stray
const DETOUR_REACH = 4;

// earlier healer nearby that won't die by 75.0 and hasn't been rp'd on this run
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

function deathsOf(h: HealerApi): Map<number, number> {
  const living = h.game.healers.filter(({ dying }) => !dying);
  return new Map(living.map((healer) => [healer.id, deathTick(poisonEstimate(healer), h.game.tick)]));
}

// Move a tick toward the 48s or the cubby. Only click the feed once, the path follows the healer. Returns whether it
// was clicked.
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

// go around the east side of the east cannon if the path would go up the west side
function viaTheEastSide(h: HealerApi, command: Command): Command {
  const south = h.me.position.y < EAST_OF_CANNON.y;
  return south && h.previewSteps(command).some(westOfTheCannon) ? h.clicks.walk(EAST_OF_CANNON) : command;
}

const WEST_OF_CANNON_X = 40;
const CANNON_ROWS = { from: 26, to: 38 };

function westOfTheCannon({ x, y }: Tile): boolean {
  return x < WEST_OF_CANNON_X && y >= CANNON_ROWS.from && y <= CANNON_ROWS.to;
}

// stop spamming the 60s if the 42s or 48s dies more than this many ticks after it
const LATE_BY = 3;

function outlivesSixty(h: HealerApi): boolean {
  const deaths = deathsOf(h);
  const sixty = deaths.get(SIXTY);
  return sixty !== undefined && [...deaths].some(([id, death]) => id !== SIXTY && death > sixty + LATE_BY);
}

// whether 75.0 is still possible: 60s with the rest of your food, 42s from poison
function seventyFiveOn(h: HealerApi): boolean {
  const sixty = livingHealer(h, SIXTY);
  const call = h.heard;
  const foods = call === null ? 0 : h.me.count(call);
  const sixtyDies = sixty === undefined || deathTickAfter(sixty, foods, h.game.tick) <= GOAL_END;
  return sixtyDies && (deathsOf(h).get(FORTY_TWO) ?? 0) <= GOAL_END;
}

// whether the 60s dies before you could run to the narnias and kill them
function sixtyDiesBeforeNarnia(h: HealerApi): boolean {
  const run = (at: Tile) => Math.ceil(chebyshev(h.me.position, at) / 2);
  const narniaEnd = Math.max(
    ...narniaRps(h, GOAL_END).map((healer) => deathTickAfter(healer, 1, h.game.tick, run(healer.position))),
  );
  return (deathsOf(h).get(SIXTY) ?? -Infinity) <= narniaEnd;
}
