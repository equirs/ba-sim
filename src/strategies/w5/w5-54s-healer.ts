import { healerScript, tile, type HealerApi, type HealerView, type ScriptSteps, type Tile } from "ba-sim";
import { chebyshev, sameTile, TICK, waveTick, letLand, typedTime } from "ba-sim/utils/basics";
import { heardChat } from "ba-sim/utils/calls";
import { redsWillKill } from "ba-sim/utils/cannon";
import { meetSix, standBy, stockFirstCall } from "ba-sim/utils/healer";
import { waitOffRunnerPaths } from "ba-sim/utils/movement";
import {
  feedEstimate,
  foodsEaten,
  isLiving,
  lastFreshSpawnClick,
  leaveForFreshSpawn,
  livingHealer,
  poisonEstimate,
  poisonHit,
  soonest,
  expectFood,
} from "ba-sim/utils/penance";
import { SPAWN_MEET } from "ba-sim/tiles";
import { W5_54S_FOODS } from "ba-sim/presets";

// 36s steps diagonal after a 36.6 food, step east to trap it against the wall
const NEXT_TO_SPAWN = tile(43, 44);

/** Earliest time to click the food, and which healer (by spawn order). */
type Food = readonly [time: number, healer: number];

type LeaveBy = () => number;

/** When to click a healer's foods, and when to stop starting new ones. */
interface Schedule {
  readonly times: readonly number[];
  readonly deadline: number;
}

const SIX_SECOND_ID = 1;
const SIX_SECOND_FOODS = 2;
// 6s's second food, wait for the first to land
const SECOND_SIX_FOOD = 11.4;
// 12s's first food must land before 15.0, so finish any 6s food after
const SIX_SECOND_DEADLINE = 12.0;
const TWELVE_SECOND_ID = 2;
const TWELVE_SECOND_SPAWN = 12.0;
const TWELVE_SECOND_TIMES = [13.2, 13.8, 14.4, 15.0, 15.6];
const TWENTY_FOUR_SECOND_ID = 4;
const TWENTY_FOUR_SECOND: readonly Food[] = [
  [24.0, TWENTY_FOUR_SECOND_ID],
  [24.6, TWENTY_FOUR_SECOND_ID],
];
// must land at 30.0, so click it the tick after a step
const LAST_TWENTY_FOUR_SECOND_CLICK = 28.8;

/**
 * 2-5-2(21)-3(30) // 0-0-0-0-7. Take 5 times before stocking: 12 of the first call, 7 of the others.
 * If you miss the 30.0 and 30.6 foods it becomes 2-5-2-2 // 0-0-0-1-6. If someone calls 51p, the 36s's last food goes
 * on the 18s or 24s instead.
 * Type when healers will end if it's past 54.0 (51.0 after a 51p).
 */
export default healerScript({
  id: "w5-54s-healer",
  name: "54s healer",
  role: "healer",
  waves: [5],
  formats: ["DuoAtt"],
  codes: [{ text: "W5 1x (36)\n2 5 2(21) 3(30)\n0 0 0 0 7", end: 54.0 }],
  *run(h) {
    expectFood(h, W5_54S_FOODS);
    h.keepCalling();
    yield* stockFirstCall(h, 1);
    yield* meetSix(h, SIX_SECOND_DEADLINE);
    const leaveForTwelve = soonest(() => leaveForFreshSpawn(h, TWELVE_SECOND_ID, TWELVE_SECOND_SPAWN));
    if (foodsEaten(h, SIX_SECOND_ID) > 0) {
      yield* feedBefore(h, SIX_SECOND_ID, { times: [SECOND_SIX_FOOD], deadline: SIX_SECOND_DEADLINE }, leaveForTwelve);
    }
    yield* h.startWalking(SPAWN_MEET);
    yield* feedThroughEighteen(h);
    yield* h.waitUntilTime(21.6);
    yield* h.startWalking(NEXT_TO_SPAWN);
    yield* feedInOrder(h, TWENTY_FOUR_SECOND);
    const leaveToFollow = soonest(() => {
      const healer = h.game.healer(TWENTY_FOUR_SECOND_ID);
      const away = healer === undefined ? 0 : Math.ceil(manhattan(h.me.position, healer.position) / 2);
      return LAST_TWENTY_FOUR_SECOND_CLICK - (away + 1) * TICK;
    });
    yield* feedRest(h, TWELVE_SECOND_ID, TWELVE_SECOND_TIMES.length, leaveToFollow);
    yield* feedRest(h, SIX_SECOND_ID, SIX_SECOND_FOODS, leaveToFollow);
    yield* followUntil(h, TWENTY_FOUR_SECOND_ID, LAST_TWENTY_FOUR_SECOND_CLICK);
    yield* lastTwentyFourFood(h);
    yield* h.waitUntilTime(31.2);
    yield* h.startWalking(NEXT_TO_SPAWN);
    yield* feedTheThirtySix(h);
    callLateEnd(h);
    // standing between a runner and trap food holds it off, don't get in the way
    yield* waitOffRunnerPaths(h, () => h.game.runnersLeft === 0);
  },
});

// feed at these times, stop if a chase runs past when you need to leave
function* feedBefore(h: HealerApi, id: number, { times, deadline }: Schedule, leaveBy: LeaveBy): ScriptSteps {
  for (const [index, time] of times.entries()) {
    yield* h.waitUntilTime(time);
    if (h.time >= deadline || foodsEaten(h, id) < index) {
      return;
    }
    yield* feedBy(h, id, leaveBy);
  }
}

// chase until the food leaves your inventory or it's time to leave
function* feedBy(h: HealerApi, id: number, leaveBy: LeaveBy): ScriptSteps {
  const food = yield* h.hearCall();
  const before = h.me.count(food);
  yield* h.send(h.clicks.feed(id, food));
  // half a tick of margin, since times are floats
  yield* h.waitUntil(() => h.me.count(food) < before || h.me.idle || h.time >= leaveBy() - TICK / 2);
  yield* letLand(h);
}

const EIGHTEEN_SECOND_ID = 3;
const EIGHTEEN_SECOND_SPAWN = 18.0;
// first food before 21.0 keeps the poison timer, second must land after the hit at 21.0
const EIGHTEEN_SECOND_TIMES = [18.0, 21.0] as const;
const TWENTY_FOUR_SECOND_SPAWN = 24.0;

// 12s only has to die by 36.0, so finish it after the 18s's first food. If you're done early, go wait at the spawn.
function* feedThroughEighteen(h: HealerApi): ScriptSteps {
  const [first, second] = EIGHTEEN_SECOND_TIMES;
  const leaveForEighteen = soonest(() => leaveForFreshSpawn(h, EIGHTEEN_SECOND_ID, EIGHTEEN_SECOND_SPAWN));
  const leaveForTwentyFour = soonest(() => leaveForFreshSpawn(h, TWENTY_FOUR_SECOND_ID, TWENTY_FOUR_SECOND_SPAWN));
  yield* feedBefore(h, TWELVE_SECOND_ID, { times: TWELVE_SECOND_TIMES, deadline: first - TICK }, leaveForEighteen);
  if (foodsEaten(h, TWELVE_SECOND_ID) >= TWELVE_SECOND_TIMES.length && h.time < first - TICK) {
    yield* h.startWalking(SPAWN_MEET);
  }
  yield* h.waitUntilTime(first);
  yield* feedBy(h, EIGHTEEN_SECOND_ID, () => lastFreshSpawnClick(EIGHTEEN_SECOND_SPAWN) + TICK);
  yield* feedRest(h, TWELVE_SECOND_ID, TWELVE_SECOND_TIMES.length, leaveForTwentyFour);
  yield* standBy(h, EIGHTEEN_SECOND_ID, () => h.game.tick >= waveTick(second));
  yield* feedBy(h, EIGHTEEN_SECOND_ID, leaveForTwentyFour);
}

// feed until it has eaten this many or it's time to leave
function* feedRest(h: HealerApi, id: number, foods: number, leaveBy: LeaveBy): ScriptSteps {
  while (foodsEaten(h, id) < foods && isLiving(h, id) && h.time < leaveBy() - TICK / 2) {
    yield* feedBy(h, id, leaveBy);
  }
}

// chase each healer until its food lands, clicking again would cancel it
function* feedInOrder(h: HealerApi, foods: readonly Food[]): ScriptSteps {
  for (const [time, healer] of foods) {
    yield* h.waitUntilTime(time);
    yield* h.feed(healer);
  }
}

// Follow the healer, step beside its next tile a tick before the click. Clicking right after a step would land a tick
// late, wherever the healer goes next.
function* followUntil(h: HealerApi, id: number, click: number): ScriptSteps {
  while (h.time < click - TICK / 2) {
    const healer = h.game.healer(id);
    const mustStep = h.time > click - TICK - TICK / 2;
    if (healer !== undefined && (mustStep || manhattan(h.me.position, healer.nextPosition) !== 1)) {
      yield* h.startWalking(besideOf(h, healer.nextPosition));
    } else {
      yield* h.wait();
    }
  }
}

function manhattan(a: Tile, b: Tile): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

// closest tile n/s/e/w of the target that isn't its own
function besideOf(h: HealerApi, target: Tile): Tile {
  const from = h.me.position;
  const around = [
    tile(target.x, target.y + 1),
    tile(target.x, target.y - 1),
    tile(target.x + 1, target.y),
    tile(target.x - 1, target.y),
  ].filter((t) => h.game.isWalkable(t) && !sameTile(t, from));
  return around.reduce((best, t) => (manhattan(from, t) < manhattan(from, best) ? t : best));
}

// If the food misses 30.0, try again for 30.6, though it only counts if the healer has pid over the scroller. Wrong
// food does no damage.
// Second call food would poison the same up to 32.4, but leaves the 36s with 6 foods for a 60.0 end.
function* lastTwentyFourFood(h: HealerApi): ScriptSteps {
  if (h.time > LAST_TWENTY_FOUR_SECOND_CLICK + TICK / 2) {
    yield* h.feed(TWENTY_FOUR_SECOND_ID);
    return;
  }
  const call = yield* h.hearCall();
  const before = h.me.count(call);
  yield* h.send(h.clicks.feed(TWENTY_FOUR_SECOND_ID, call));
  yield* h.wait();
  if (h.me.count(call) < before) {
    return;
  }
  const hitpoints = twentyFourHitpoints(h);
  // clicking now would restart the wait, let the pending food go through
  yield* h.wait();
  if (twentyFourHitpoints(h) < hitpoints) {
    h.note("landed the 24s's last first call food at 30.6");
    return;
  }
  // a pending first call food would land late as wrong food, walk to cancel it
  if (h.me.count(call) === before) {
    const healer = h.game.healer(TWENTY_FOUR_SECOND_ID);
    yield* healer === undefined ? h.wait() : h.startWalking(besideOf(h, healer.nextPosition));
  }
  yield* h.feed(TWENTY_FOUR_SECOND_ID);
  h.note("missed the 30.0 food, so the 24s took a second call food");
}

function twentyFourHitpoints(h: HealerApi): number {
  return h.game.healer(TWENTY_FOUR_SECOND_ID)?.hitpoints ?? 0;
}

const THIRTY_SIX_SECOND: readonly Food[] = [
  [36.6, 5],
  [37.8, 5],
  [39.0, 5],
  [40.2, 5],
  [40.8, 5],
  [41.4, 5],
  [42.0, 5],
];

function* feedTheThirtySix(h: HealerApi): ScriptSteps {
  const foods = THIRTY_SIX_SECOND.slice(0, h.me.count(yield* h.hearCall()));
  for (const [index, [time, healer]] of foods.entries()) {
    yield* standBy(h, healer, () => h.game.tick >= waveTick(time));
    yield* index === foods.length - 1 && heardFiftyOne(h) ? lastFoodForFiftyOne(h, healer) : h.feed(healer);
  }
}

// someone called 51p: 36s is on them with reds loaded
function heardFiftyOne(h: HealerApi): boolean {
  return heardChat(h, "51p");
}

const FIFTY_ONE = waveTick(51.0);
// health bars are only an estimate, so any death predicted this close to 51.0 might miss it
const DEATH_MARGIN = 2;
// decide this many ticks early, since healers can walk away from you
const DECIDE_EARLY = 3;

// After a 51p, put the 36s's last food on the 18s or 24s if it would outlive 51.0, since reds speed up the 36s. Reds
// can hit those too, so wait as long as possible before choosing.
// If no food makes 51.0, feed whichever lives longest for a 54.0. If both die in time, the 36s gets it.
function* lastFoodForFiftyOne(h: HealerApi, thirtySix: number): ScriptSteps {
  for (;;) {
    const now = h.game.tick;
    const deaths = [EIGHTEEN_SECOND_ID, TWENTY_FOUR_SECOND_ID]
      .flatMap((id) => livingHealer(h, id) ?? [])
      .map((healer) => ({ healer, death: deathOf(healer, now) }));
    const needing = deaths
      .filter(({ death }) => death > FIFTY_ONE - DEATH_MARGIN)
      .flatMap(({ healer, death }) => {
        const lastClick = lastClickForFiftyOne(h, healer, now);
        return lastClick === null ? [] : [{ healer, death, lastClick }];
      })
      // feed the longest living one, one that barely misses will probably die in time anyway
      .sort((a, b) => b.death - a.death);
    const first = needing[0];
    if (first === undefined) {
      // 51.0 isn't possible anymore, so feed the longest living one for a 54.0
      const latest = deaths.filter(({ death }) => death > FIFTY_ONE).sort((a, b) => b.death - a.death)[0];
      yield* h.feed(latest?.healer.id ?? thirtySix);
      return;
    }
    if (h.game.eggsLoaded("red") === 0 || now >= first.lastClick - DECIDE_EARLY) {
      h.note("gave the 36s's last food to the 18s or 24s for the 51p");
      yield* h.feed(first.healer.id);
      return;
    }
    yield* standBy(h, first.healer.id, () => h.game.tick > now);
  }
}

// how far ahead to simulate a death
const MOST_TICKS = 100;

// simulated death tick from its health bar, poison, eggs in the air and a food landing on `fedOn` if given
function deathOf(healer: HealerView, now: number, fedOn?: number): number {
  const played = poisonEstimate(healer);
  for (let tick = now + 1; tick <= now + MOST_TICKS; tick++) {
    if (tick === fedOn) {
      feedEstimate(played, tick);
    }
    poisonHit(played, tick);
    played.hitpoints -= healer.eggHits
      .filter(({ landsOn }) => landsOn === tick)
      .reduce((sum, { damage }) => sum + damage, 0);
    if (played.hitpoints <= 0) {
      return tick;
    }
  }
  return Infinity;
}

// last tick to click a food that still kills it by 51.0, including the run to it, or null
function lastClickForFiftyOne(h: HealerApi, healer: HealerView, now: number): number | null {
  const run = Math.ceil(chebyshev(h.me.position, healer.position) / 2) + 1;
  for (let fedOn = FIFTY_ONE; fedOn > now + run; fedOn--) {
    if (deathOf(healer, now, fedOn) <= FIFTY_ONE) {
      return fedOn - run;
    }
  }
  return null;
}

const USUAL_END = waveTick(54.0);

// Type when healers will end if it's past 54.0 (51.0 after a 51p) so main can hold the check. Ignore any that reds will
// kill, poison alone would make the call too late.
function callLateEnd(h: HealerApi): void {
  const now = h.game.tick;
  const late = h.game.healers.filter((healer) => !healer.dying && !redsWillKill(h, healer));
  const end = Math.max(now, ...late.map((healer) => deathOf(healer, now)));
  if (h.game.healersOut === h.game.healersTotal && end > (heardFiftyOne(h) ? FIFTY_ONE : USUAL_END)) {
    h.chat(typedTime(end));
  }
}
