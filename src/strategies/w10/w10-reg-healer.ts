import { chebyshev, healerScript, sameTile, tile, type HealerApi, type HealerView, type ScriptSteps } from "ba-sim";
import {
  deathTick,
  eachTick,
  feedRegFirstCall,
  feedRegSecondCall,
  feedWithOneClick,
  finishHealers,
  poisonEstimate,
  poisonTracker,
  restockRegLastCall,
  stockFirstCall,
  type PoisonTracker,
  type RegCode,
} from "ba-sim/strats";
import { HEALER_DISPENSER, WEST_LAUNCHER } from "ba-sim/tiles";

const BY_THE_TRAP = tile(44, 38);
const NORTH_OF_THE_CANNON = tile(22, 28);
// beside the 48s's spot on (23, 31) by the main on the ramp, off its way in from the east
const BY_THE_CANNON = tile(24, 30);
const REG_CODE: RegCode = {
  nearSpawn: tile(39, 46),
  // beside the healer spawn, for the 42s's and 48s's first foods
  atSpawn: tile(37, 46),
  // on the way from the spawn to the dispenser, clear of the stack in the loop
  restockVia: tile(34, 40),
  // on the 48s's way to the defender by the trap, where it lures to (user)
  fortyEightToward: tile(40, 45),
};
// the second call's foods on the 42s and 48s
const RESERVE_FOODS = [
  [5, 5],
  [6, 1],
] as const;

// whether a living 42s or 48s missed some of its second call foods, e.g. after a 42s wandered off (user)
function reserveShort(h: HealerApi): boolean {
  return RESERVE_FOODS.some(([id, foods]) => {
    const healer = h.game.healer(id);
    return healer !== undefined && !healer.dying && healer.foodsEaten < foods;
  });
}

// the red eggs the shooters dupe during the stall, as damage a tick on the healer nearest the cannon
const EGG_DAMAGE_PER_TICK = 1.5;

// how close a healer must be to feed it without chasing
const IN_REACH = 2;
const BY_THE_LAUNCHER = 5;
// 78.0, the wave end the strat aims for
const WAVE_END_GOAL = 130;

// Returns when poison, and eggs during the stall on the healer nearest the cannon, kill each healer, from health bars.
function deathTicks(h: HealerApi, living: readonly HealerView[]): Map<HealerView, number> {
  const [nearest] = [...living].sort(
    (a, b) => chebyshev(a.position, WEST_LAUNCHER) - chebyshev(b.position, WEST_LAUNCHER),
  );
  const stallEnd = h.game.stallEndsOn ?? 0;
  return new Map(
    living.map((healer) => [
      healer,
      deathTick(poisonEstimate(healer), h.game.tick, (tick) =>
        healer === nearest && tick < stallEnd ? EGG_DAMAGE_PER_TICK : 0,
      ),
    ]),
  );
}

// a healer this close to the cannon that follows a player is on its way, and one farther may be stuck or wandering
const COMING_RANGE = 10;

function comingToTheCannon({ position, target }: HealerView): boolean {
  return target?.kind === "player" && chebyshev(position, WEST_LAUNCHER) <= COMING_RANGE;
}

// A healer that sprays the healer player loses its target and wanders, so one that won't die by 78.0 gets a food as it
// comes up to spray.
function aboutToSpray(h: HealerApi, living: readonly HealerView[], deaths: ReadonlyMap<HealerView, number>) {
  return living
    .filter(
      ({ target, position }) =>
        target?.kind === "player" &&
        sameTile(target.position, h.me.position) &&
        chebyshev(position, h.me.position) <= IN_REACH,
    )
    .find((healer) => deaths.get(healer)! > WAVE_END_GOAL);
}

/**
 * Returns the healer to feed next. A healer about to spray the healer player comes first. Then the healer that poison
 * and eggs kill last, if it is in reach or isn't coming to the cannon, else whoever in reach dies last. With none in
 * reach, the healer player goes after the one that dies last, rather than wait for it.
 */
function nextToFeed(h: HealerApi): HealerView | undefined {
  const living = h.game.healers.filter(({ dying }) => !dying);
  const deaths = deathTicks(h, living);
  const sprayer = aboutToSpray(h, living, deaths);
  if (sprayer !== undefined) {
    return sprayer;
  }
  const lastFirst = (healers: readonly HealerView[]) => [...healers].sort((a, b) => deaths.get(b)! - deaths.get(a)!);
  // a healer by the cannon is a short walk, though one that follows another player may stop a few tiles off
  const inReach = (healer: HealerView) =>
    chebyshev(healer.position, h.me.position) <= IN_REACH ||
    chebyshev(healer.position, WEST_LAUNCHER) <= BY_THE_LAUNCHER;
  const [last] = lastFirst(living);
  if (last !== undefined && (inReach(last) || !comingToTheCannon(last))) {
    return last;
  }
  return lastFirst(living.filter(inReach))[0] ?? last;
}

/**
 * The last call, 0/1 - 3 - 7 when every healer reaches the cannon. Each food goes to the healer that would die last, so
 * a healer that wanders off from the cannon's eggs gets more, and a 42s that poison finishes in time gets none.
 */
function* feedThirdCall(h: HealerApi): ScriptSteps {
  yield* h.send(h.clicks.walk(NORTH_OF_THE_CANNON));
  yield* h.walkTo(BY_THE_CANNON);
  yield* h.waitUntilTime(60.6);
  const outOfFood = () => h.heard !== null && h.me.count(h.heard) === 0;
  const done = () => outOfFood() || h.game.healers.every(({ dying }) => dying);
  while (!done()) {
    const target = nextToFeed(h);
    yield* target === undefined ? h.wait() : feedWithOneClick(h, target.id, 1);
  }
}

/**
 * The healer's half of W10 Reg, with the code 2 - 5(27) - 1 - 1 // 1(33) - 0 - 1(33) - 1 - 5 - 1 // 0/1 - 3 - 7.
 * It alchs the horn before stocking, which leaves room for 14 of the last call's food after the restock.
 */
export default healerScript({
  id: "w10-reg-healer",
  name: "W10 Reg healer",
  role: "healer",
  waves: [10],
  codes: [
    { text: "W10 alch reg (42 48 60)\n2 5(27) 1 1\n1(33) 0 1(33) 1 5 1\n14-14 restock\n0 0 0 0 0/1 3 7", end: 78.0 },
  ],
  *run(h) {
    h.keepCalling();
    const tracker = poisonTracker();
    yield* eachTick(() => tracker.update(h.game.tick, h.game.healers), playWave(h, tracker));
  },
});

function* playWave(h: HealerApi, tracker: PoisonTracker): ScriptSteps {
  yield* h.send(h.clicks.walk(HEALER_DISPENSER));
  yield* h.alchHorn();
  yield* stockFirstCall(h, 0);
  yield* h.send(h.clicks.walk(BY_THE_TRAP));
  yield* feedRegFirstCall(h, REG_CODE);
  const secondCall = yield* feedRegSecondCall(h, REG_CODE, tracker);
  yield* restockRegLastCall(h, secondCall, REG_CODE, reserveShort(h));
  yield* feedThirdCall(h);
  yield* finishHealers(h);
}
