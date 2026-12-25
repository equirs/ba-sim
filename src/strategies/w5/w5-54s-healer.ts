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
} from "ba-sim/utils/penance";
import { HEALER_DISPENSER, SPAWN_MEET } from "ba-sim/tiles";

// a food clicked at 36.6 finds the 36s stepped to a diagonal, so the player steps east and traps it against the wall
const NEXT_TO_SPAWN = tile(43, 44);
const NORTH_OF_SPAWN = tile(43, 45);
const EAST_OF_SPAWN = tile(42, 44);

/** A food in the code: the earliest time to click it, and the healer's spawn order. */
type Food = readonly [time: number, healer: number];

type LeaveBy = () => number;

/** The times to click a healer's foods, and the time to stop starting them. */
interface Schedule {
  readonly times: readonly number[];
  readonly deadline: number;
}

const FIFTY_ONE = waveTick(51.0);
const USUAL_END = waveTick(54.0);
// the health bar only estimates hitpoints, so a death predicted this close to 51.0 might come after it
const DEATH_MARGIN = 2;
// ticks before the last click to decide, since a healer walking away can push the click back fast
const DECIDE_EARLY = 3;
// how far ahead a healer's death is played out
const MOST_TICKS = 100;

const SIX_SECOND_ID = 1;
const SIX_SECOND_FOODS = 2;
// the 6s's second food, which waits for the first to land
const SECOND_SIX_FOOD = 11.4;
// the 12s's first food has to land before 15.0, so a later 6s food waits
const SIX_SECOND_DEADLINE = 12.0;
const TWELVE_SECOND_ID = 2;
const TWELVE_SECOND_SPAWN = 12.0;
const TWELVE_SECOND_TIMES = [13.2, 13.8, 14.4, 15.0, 15.6];
const EIGHTEEN_SECOND_ID = 3;
const EIGHTEEN_SECOND_SPAWN = 18.0;
// a first food before 21.0 keeps the spawn's poison timer, and the second has to land after the hit at 21.0
const EIGHTEEN_SECOND_TIMES = [18.0, 21.0] as const;
const TWENTY_FOUR_SECOND_ID = 4;
const TWENTY_FOUR_SECOND_SPAWN = 24.0;
const TWENTY_FOUR_SECOND: readonly Food[] = [
  [24.0, TWENTY_FOUR_SECOND_ID],
  [24.6, TWENTY_FOUR_SECOND_ID],
];
// the 24s's timing is precise: this click has to land at 30.0, so it goes out on the tick after a step
const LAST_TWENTY_FOUR_SECOND_CLICK = 28.8;
const THIRTY_SIX_SECOND: readonly Food[] = [
  [36.6, 5],
  [37.8, 5],
  [39.0, 5],
  [40.2, 5],
  [40.8, 5],
  [41.4, 5],
  [42.0, 5],
];

// the call that the 36s is on a shooter with reds loaded, so a 51.0 is possible
function heardFiftyOne(h: HealerApi): boolean {
  return heardChat(h, "51p");
}

// the healer's death tick, played from its health bar with its poison, the eggs flying at it, and a food landing on
// `fedOn` if given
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

// the last tick to click a food on the healer that still kills it by 51.0, allowing for the run to it, or null
function lastClickForFiftyOne(h: HealerApi, healer: HealerView, now: number): number | null {
  const run = Math.ceil(chebyshev(h.me.position, healer.position) / 2) + 1;
  for (let fedOn = FIFTY_ONE; fedOn > now + run; fedOn--) {
    if (deathOf(healer, now, fedOn) <= FIFTY_ONE) {
      return fedOn - run;
    }
  }
  return null;
}

// After a 51p, the 36s's last food goes to the 18s or 24s that would otherwise outlive 51.0, while the reds speed up
// the 36s. The reds can still hit either, so it waits until shortly before the latest click that still works, or for
// the reds to run out. The eggs in flight by then show which one needs it. When no food can make 51.0, the one living
// longest gets it for the 54.0, and with neither outliving 51.0, the 36s does.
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
      // the one that would live longest needs it most, since one only just within the margin likely dies in time
      .sort((a, b) => b.death - a.death);
    const first = needing[0];
    if (first === undefined) {
      // no food makes 51.0 now, so it goes to the one that would live longest, for the 54.0, if either outlives 51.0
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

// Types the healers' end once the food is used up, when it comes after 54.0, or 51.0 after a 51p, so the main can hold
// the check to it. A healer the reds will kill at the cannon doesn't set it, as poison alone would call it late.
function callLateEnd(h: HealerApi): void {
  const now = h.game.tick;
  const late = h.game.healers.filter((healer) => !healer.dying && !redsWillKill(h, healer));
  const end = Math.max(now, ...late.map((healer) => deathOf(healer, now)));
  if (h.game.healersOut === h.game.healersTotal && end > (heardFiftyOne(h) ? FIFTY_ONE : USUAL_END)) {
    h.chat(typedTime(end));
  }
}

function* feedTheThirtySix(h: HealerApi): ScriptSteps {
  const foods = THIRTY_SIX_SECOND.slice(0, h.me.count(yield* h.hearCall()));
  for (const [index, [time, healer]] of foods.entries()) {
    yield* standBy(h, healer, () => h.game.tick >= waveTick(time));
    yield* index === foods.length - 1 && heardFiftyOne(h) ? lastFoodForFiftyOne(h, healer) : h.feed(healer);
  }
}

// each food chases its healer until it lands, since another click would cancel it
function* feedInOrder(h: HealerApi, foods: readonly Food[]): ScriptSteps {
  for (const [time, healer] of foods) {
    yield* h.waitUntilTime(time);
    yield* h.feed(healer);
  }
}

// Follows the healer, and steps beside its next tile on the tick before the click. A click right after a step can't land
// on its own tick, and then lands on the next one wherever the healer steps.
function* followUntil(h: HealerApi, id: number, click: number): ScriptSteps {
  // half a tick of margin, since times are floats
  while (h.time < click - TICK / 2) {
    const healer = h.game.healer(id);
    const mustStep = h.time > click - TICK - TICK / 2;
    if (healer !== undefined && (mustStep || manhattan(h.me.position, healer.nextPosition) !== 1)) {
      yield* h.send(h.clicks.walk(besideOf(h, healer.nextPosition)));
    } else {
      yield* h.wait();
    }
  }
}

function manhattan(a: Tile, b: Tile): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

// the closest tile the player can stand on north, south, east or west of the target, other than their own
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

// chases the healer until the food leaves the inventory or it's time to leave
function* feedBy(h: HealerApi, id: number, leaveBy: LeaveBy): ScriptSteps {
  const food = yield* h.hearCall();
  const before = h.me.count(food);
  yield* h.send(h.clicks.feed(id, food));
  // half a tick of margin, since times are floats
  yield* h.waitUntil(() => h.me.count(food) < before || h.me.idle || h.time >= leaveBy() - TICK / 2);
  yield* letLand(h);
}

// feeds at the times until the deadline, and stops if a chase runs past the time to leave
function* feedBefore(h: HealerApi, id: number, { times, deadline }: Schedule, leaveBy: LeaveBy): ScriptSteps {
  for (const [index, time] of times.entries()) {
    yield* h.waitUntilTime(time);
    if (h.time >= deadline || foodsEaten(h, id) < index) {
      return;
    }
    yield* feedBy(h, id, leaveBy);
  }
}

// feeds until the healer has eaten this many, or it's time to leave
function* feedRest(h: HealerApi, id: number, foods: number, leaveBy: LeaveBy): ScriptSteps {
  while (foodsEaten(h, id) < foods && isLiving(h, id) && h.time < leaveBy() - TICK / 2) {
    yield* feedBy(h, id, leaveBy);
  }
}

// The 12s only has to die by 36.0, so foods it hasn't eaten by the 18s's spawn wait for the 18s's first. A healer done
// early moves in on the spawn.
function* feedThroughEighteen(h: HealerApi): ScriptSteps {
  const [first, second] = EIGHTEEN_SECOND_TIMES;
  const leaveForEighteen = soonest(() => leaveForFreshSpawn(h, EIGHTEEN_SECOND_ID, EIGHTEEN_SECOND_SPAWN));
  const leaveForTwentyFour = soonest(() => leaveForFreshSpawn(h, TWENTY_FOUR_SECOND_ID, TWENTY_FOUR_SECOND_SPAWN));
  yield* feedBefore(h, TWELVE_SECOND_ID, { times: TWELVE_SECOND_TIMES, deadline: first - TICK }, leaveForEighteen);
  if (foodsEaten(h, TWELVE_SECOND_ID) >= TWELVE_SECOND_TIMES.length && h.time < first - TICK) {
    yield* h.send(h.clicks.walk(SPAWN_MEET));
  }
  yield* h.waitUntilTime(first);
  yield* feedBy(h, EIGHTEEN_SECOND_ID, () => lastFreshSpawnClick(EIGHTEEN_SECOND_SPAWN) + TICK);
  yield* feedRest(h, TWELVE_SECOND_ID, TWELVE_SECOND_TIMES.length, leaveForTwentyFour);
  yield* standBy(h, EIGHTEEN_SECOND_ID, () => h.game.tick >= waveTick(second));
  yield* feedBy(h, EIGHTEEN_SECOND_ID, leaveForTwentyFour);
}

function twentyFourHitpoints(h: HealerApi): number {
  return h.game.healer(TWENTY_FOUR_SECOND_ID)?.hitpoints ?? 0;
}

// A food that misses 30.0 tries again for 30.6, which counts for the first call only if the healer's PID beats the
// scroller's. Wrong food costs no hitpoints. A food of the second call lands the same poison hits up to 32.4, but then
// the 36s gets only 6 foods and the wave ends at 60.0.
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
  // a click here would restart the wait, so the pending food gets this tick
  yield* h.wait();
  if (twentyFourHitpoints(h) < hitpoints) {
    h.note("landed the 24s's last first call food at 30.6");
    return;
  }
  // a pending first call food out of reach would land later as wrong food, and a walk cancels it
  if (h.me.count(call) === before) {
    const healer = h.game.healer(TWENTY_FOUR_SECOND_ID);
    yield* healer === undefined ? h.wait() : h.send(h.clicks.walk(besideOf(h, healer.nextPosition)));
  }
  yield* h.feed(TWENTY_FOUR_SECOND_ID);
  h.note("missed the 30.0 food, so the 24s took a second call food");
}

/**
 * The healer's half of W5 54s, with the code 2-5-2(21)-3(30) // 0-0-0-0-7. They take five of the call before
 * stocking, which leaves twelve of it for the first call, and seven of each other food for the second. Missing the 30.0
 * and 30.6 foods changes the code to 2-5-2-2 // 0-0-0-1-6. A 51p call moves the 36s's last food to the 18s or 24s.
 * Types the healers' end once the food is used up, if it comes after 54.0, or after 51.0 with a 51p.
 */
export default healerScript({
  id: "w5-54s-healer",
  name: "54s healer",
  role: "healer",
  waves: [5],
  formats: ["DuoAtt"],
  codes: [{ text: "W5 1x (36)\n2 5 2(21) 3(30)\n0 0 0 0 7", end: 54.0 }],
  *run(h) {
    h.keepCalling();
    yield* h.send(h.clicks.walk(HEALER_DISPENSER));
    yield* stockFirstCall(h, 1);
    yield* meetSix(h, SIX_SECOND_DEADLINE);
    const leaveForTwelve = soonest(() => leaveForFreshSpawn(h, TWELVE_SECOND_ID, TWELVE_SECOND_SPAWN));
    if (foodsEaten(h, SIX_SECOND_ID) > 0) {
      yield* feedBefore(h, SIX_SECOND_ID, { times: [SECOND_SIX_FOOD], deadline: SIX_SECOND_DEADLINE }, leaveForTwelve);
    }
    yield* h.send(h.clicks.walk(SPAWN_MEET));
    yield* feedThroughEighteen(h);
    yield* h.waitUntilTime(21.6);
    yield* h.send(h.clicks.walk(NEXT_TO_SPAWN));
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
    yield* h.send(h.clicks.walk(NORTH_OF_SPAWN));
    yield* h.waitUntilTime(31.8);
    yield* h.send(h.clicks.walk(EAST_OF_SPAWN));
    yield* h.waitUntilTime(33.0);
    yield* h.send(h.clicks.walk(NEXT_TO_SPAWN));
    yield* feedTheThirtySix(h);
    callLateEnd(h);
    // a healer left standing between a runner and the trap food holds it off the food
    yield* waitOffRunnerPaths(h, () => h.game.runnersLeft === 0);
  },
});
