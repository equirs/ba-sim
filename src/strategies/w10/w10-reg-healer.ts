import { healerScript, tile, type HealerApi, type HealerView, type ScriptSteps } from "ba-sim";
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
import { deathTick, poisonEstimate, poisonTracker, type PoisonTracker } from "ba-sim/utils/penance";
import { fortyEightOnMain } from "ba-sim/presets";
import { HEALER_DISPENSER, WEST_LAUNCHER } from "ba-sim/tiles";

const BY_THE_TRAP = tile(44, 38);
// beside the pocket on (23, 31), off the followers' way in from the east
const BY_THE_CANNON = tile(24, 31);
// beside the 60s the main pins on (24, 34), where the healer player meets it and the defender's followers come in
const BY_THE_PINNED_60S = tile(24, 33);
const REG_CODE: RegCode = {
  nearSpawn: tile(39, 46),
  // beside the healer spawn, for the 42s's and 48s's first foods
  atSpawn: tile(37, 46),
  // on the way from the spawn to the dispenser, clear of the stack in the loop
  restockVia: tile(34, 40),
  // on the 48s's way to the defender by the trap, where it lures to
  fortyEightToward: tile(40, 45),
  // 2(21), computed from the 6s's first food
  spacedSix: true,
};
// the second call's foods on the 42s and 48s
const RESERVE_FOODS = [
  [5, 5],
  [6, 1],
] as const;

// whether a living 42s or 48s missed some of its second call foods, e.g. after a 42s wandered off
function reserveShort(h: HealerApi): boolean {
  return RESERVE_FOODS.some(([id, foods]) => {
    const healer = h.game.healer(id);
    return healer !== undefined && !healer.dying && healer.foodsEaten < foods;
  });
}

// the red eggs the shooters fire, as damage a tick on the healer nearest the cannon, e.g. the 60s pinned on (24, 34)
const EGG_DAMAGE_PER_TICK = 1.5;

// how close a healer must be to feed it without chasing
const IN_REACH = 2;
const BY_THE_LAUNCHER = 5;
// 78.0, the wave end the strat aims for
const WAVE_END_GOAL = 130;

// Returns when poison, and eggs on the healer nearest the cannon until the stall or the goal ends, kill each healer, from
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
function nextToFeed(h: HealerApi, feedable: (healer: HealerView) => boolean): HealerView | undefined {
  const living = h.game.healers.filter((healer) => !healer.dying && feedable(healer));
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

// Whether a healer beside the player, or one still walking to the cannon, is worth staying put for. One that stopped
// elsewhere, e.g. on the player's own tile, needs a step.
function holdsTheTile(h: HealerApi): boolean {
  const walking = (healer: HealerView) => !sameTile(healer.position, healer.nextPosition);
  return h.game.healers.some(
    (healer) => !healer.dying && (besideMe(h, healer) || (comingToTheCannon(healer) && walking(healer))),
  );
}

/**
 * The last call, 0/1 - 3 - 7 when every healer reaches the cannon. Each food goes to the healer that would die last, so
 * a healer that wanders off from the cannon's eggs gets more, and a 42s that poison finishes in time gets none.
 */
function* feedThirdCall(h: HealerApi): ScriptSteps {
  // the main's "48 me" leaves the 60s to the defender, else the main pins it
  const pinned = !fortyEightOnMain(h);
  yield* h.walkTo(pinned ? BY_THE_PINNED_60S : BY_THE_CANNON);
  yield* h.waitUntilTime(60.6);
  const outOfFood = () => h.heard !== null && h.me.count(h.heard) === 0;
  const done = () => outOfFood() || h.game.healers.every(({ dying }) => dying);
  while (!done()) {
    // on (24, 34)'s pin, the healer player feeds only from its tile, which the followers walk up to
    const holding = pinned && sameTile(h.me.position, BY_THE_PINNED_60S) && holdsTheTile(h);
    const target = nextToFeed(h, (healer) => !holding || besideMe(h, healer));
    yield* target === undefined ? h.wait() : feedWithOneClick(h, target.id, 1);
  }
}

/**
 * The healer's half of W10 Reg, with the code 2(21) - 5(27) - 1 - 1 // 1(33) - 0 - 1(33) - 1 - 5 - 1 // 0/1 - 3 - 7.
 * It alchs the horn before stocking, which leaves room for 14 of the last call's food after the restock.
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
  const firstCall = yield* feedRegFirstCall(h, REG_CODE, tracker);
  const secondCall = yield* feedRegSecondCall(h, REG_CODE, { firstCall, tracker });
  yield* restockRegLastCall(h, secondCall, REG_CODE, reserveShort(h));
  yield* feedThirdCall(h);
  yield* finishHealers(h);
}
