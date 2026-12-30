import { healerScript, tile, type HealerApi, type HealerView, type RunnerView, type ScriptSteps } from "ba-sim";
import { chebyshev, sameTile, eachTick } from "ba-sim/utils/basics";
import { launcherDistance } from "ba-sim/utils/cannon";
import {
  besideMe,
  feedRegFirstCall,
  feedRegSecondCall,
  feedWithOneClick,
  finishHealers,
  restockRegLastCall,
  stockFirstCall,
  type RegCode,
} from "ba-sim/utils/healer";
import {
  deathTick,
  poisonEstimate,
  poisonTracker,
  type PoisonTracker,
  followsMe,
  luredTo,
  expectFood,
} from "ba-sim/utils/penance";
import { fortyEightOnMain, W10_REG_FOODS } from "ba-sim/presets";
import { WEST_LAUNCHER } from "ba-sim/tiles";

/**
 * 2(21) - 5(27) - 1 - 1 // 1(33) - 0 - 1(33) - 1 - 5 - 1 // 0/1 - 3 - 7.
 * Alch the horn before stocking to fit 14 last call foods after the restock.
 */
export default healerScript({
  id: "w10-reg-healer",
  name: "Reg healer",
  role: "healer",
  waves: [10],
  formats: ["DuoAtt"],
  codes: [
    {
      text: "W10 alch reg (42 48 60)\n2(21) 5(27) 1 1\n1(33) 0 1(33) 1 5 1\n14-14 restock\n0 0 0 0 0/1 3 7",
      end: 78.0,
    },
  ],
  *run(h) {
    expectFood(h, W10_REG_FOODS);
    h.keepCalling();
    const tracker = poisonTracker();
    yield* eachTick(() => tracker.update(h.game.tick, h.game.healers), playWave(h, tracker));
  },
});

const BY_THE_TRAP = tile(44, 38);
const REG_CODE: RegCode = {
  nearSpawn: tile(39, 46),
  // beside healer spawn, for the 42s and 48s's first foods
  atSpawn: tile(37, 46),
  // way from the spawn to the dispenser, clear of the auto multi setup
  restockVia: tile(34, 40),
  // on the 48s's path to def by trap
  fortyEightToward: tile(40, 45),
  // 2(21), counting from the 6s's first food
  spacedSix: true,
  guard: { anyReaim: true, ignore: (runner) => !cantBeBumped(runner) },
};

// Runner 1 has no time to spare on ew or ww. If you bump it, runners 2 and 3 target the trap food before it eats, and
// the auto multi breaks.
function cantBeBumped({ id, freeMovements: [first, second] }: RunnerView): boolean {
  return id === 1 && (first === "east" || first === "west") && second === "west";
}

function* playWave(h: HealerApi, tracker: PoisonTracker): ScriptSteps {
  yield* stockFirstCall(h, 0, { alch: true });
  yield* h.startWalking(BY_THE_TRAP);
  const firstCall = yield* feedRegFirstCall(h, REG_CODE, tracker);
  const secondCall = yield* feedRegSecondCall(h, REG_CODE, { firstCall, tracker });
  yield* restockRegLastCall(h, secondCall, REG_CODE, reserveShort(h));
  yield* feedThirdCall(h);
  yield* finishHealers(h);
}

// second call foods on the 42s and 48s
const RESERVE_FOODS = [
  [5, 5],
  [6, 1],
] as const;

// whether the 42s or 48s is alive and still short, e.g. a 42s wandered off
function reserveShort(h: HealerApi): boolean {
  return RESERVE_FOODS.some(([id, foods]) => {
    const healer = h.game.healer(id);
    return healer !== undefined && !healer.dying && healer.foodsEaten < foods;
  });
}

// next to the pocket at (23,31), out of the way of healers coming from the east
const BY_THE_CANNON = tile(24, 31);
// beside the 60s that main pins on (24,34), def's healers come in here too
const BY_THE_PINNED_60S = tile(24, 33);

/**
 * Last call, 0/1 - 3 - 7 if everyone makes it to the cannon. Always feed whoever would die last, so one that wanders
 * off from the eggs gets more, and a 42s that will die to poison in time gets none.
 */
function* feedThirdCall(h: HealerApi): ScriptSteps {
  // "48 me" means def has the 60s, otherwise main pins it
  const pinned = !fortyEightOnMain(h);
  yield* h.walkTo(pinned ? BY_THE_PINNED_60S : BY_THE_CANNON);
  yield* h.waitUntilTime(60.6);
  const outOfFood = () => h.heard !== null && h.me.count(h.heard) === 0;
  const done = () => outOfFood() || h.game.healers.every(({ dying }) => dying);
  while (!done()) {
    // if it's pinned on (24,34), stay on your tile and let the others walk up to you
    const holding = pinned && sameTile(h.me.position, BY_THE_PINNED_60S) && holdsTheTile(h);
    const target = nextToFeed(h, (healer) => !holding || besideMe(h, healer));
    yield* target === undefined ? h.wait() : feedWithOneClick(h, target.id, 1);
  }
}

// Whether to stay put: a healer is beside you or still on its way to the cannon. If one stopped somewhere else (e.g. on
// your tile), you need to step.
function holdsTheTile(h: HealerApi): boolean {
  const walking = (healer: HealerView) => !sameTile(healer.position, healer.nextPosition);
  return h.game.healers.some(
    (healer) => !healer.dying && (besideMe(h, healer) || (comingToTheCannon(h, healer) && walking(healer))),
  );
}

// this close and following a player means it's on its way, any further and it may be stuck or wandering
const COMING_RANGE = 10;

function comingToTheCannon(h: HealerApi, healer: HealerView): boolean {
  return luredTo(h, healer) !== null && chebyshev(healer.position, WEST_LAUNCHER) <= COMING_RANGE;
}

// how close to feed without chasing
const IN_REACH = 2;
const BY_THE_LAUNCHER = 5;

/**
 * Who to feed next. First, anyone about to spray you. Then whoever would die last, if they're in reach or not coming to
 * the cannon. Otherwise, whoever in reach would die last. If nobody's in reach, go after the one that would die last
 * instead of waiting.
 */
function nextToFeed(h: HealerApi, feedable: (healer: HealerView) => boolean): HealerView | undefined {
  const living = h.game.healers.filter((healer) => !healer.dying && feedable(healer));
  const deaths = deathTicks(h, living);
  const sprayer = aboutToSpray(h, living, deaths);
  if (sprayer !== undefined) {
    return sprayer;
  }
  const lastFirst = (healers: readonly HealerView[]) => [...healers].sort((a, b) => deaths.get(b)! - deaths.get(a)!);
  // healers by the cannon are a short walk, but ones on another player may stop a few tiles off
  const inReach = (healer: HealerView) =>
    chebyshev(healer.position, h.me.position) <= IN_REACH ||
    chebyshev(healer.position, WEST_LAUNCHER) <= BY_THE_LAUNCHER;
  const [last] = lastFirst(living);
  if (last !== undefined && (inReach(last) || !comingToTheCannon(h, last))) {
    return last;
  }
  return lastFirst(living.filter(inReach))[0] ?? last;
}

// damage per tick from reds on the healer nearest the cannon, e.g. the 60s pinned on (24,34)
const EGG_DAMAGE_PER_TICK = 1.5;

// 78.0, the end to aim for
const WAVE_END_GOAL = 130;

// When each healer will die from poison, plus eggs on the one nearest the cannon until the stall or goal ends. Goes by
// health bars.
function deathTicks(h: HealerApi, living: readonly HealerView[]): Map<HealerView, number> {
  const distance = ({ position }: HealerView) => launcherDistance(position, WEST_LAUNCHER);
  const [nearest] = [...living].sort((a, b) => distance(a) - distance(b));
  const eggsUntil = Math.max(h.game.stallEndsOn ?? 0, WAVE_END_GOAL);
  return new Map(
    living.map((healer) => [
      healer,
      deathTick(poisonEstimate(healer), h.game.tick, (tick) =>
        healer === nearest && tick < eggsUntil ? EGG_DAMAGE_PER_TICK : 0,
      ),
    ]),
  );
}

// Healers wander off after spraying you, so if one won't die by 78.0, feed it as it comes up to spray.
function aboutToSpray(h: HealerApi, living: readonly HealerView[], deaths: ReadonlyMap<HealerView, number>) {
  return living
    .filter((healer) => followsMe(h, healer) && chebyshev(healer.position, h.me.position) <= IN_REACH)
    .find((healer) => deaths.get(healer)! > WAVE_END_GOAL);
}
