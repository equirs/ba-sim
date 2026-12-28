import { healerScript, tile, type HealerApi, type ScriptSteps, type Tile } from "ba-sim";
import { chebyshev, sameTile, waveTick } from "ba-sim/utils/basics";
import { guessPoison } from "ba-sim/utils/calls";
import { collectorBlocksWest } from "ba-sim/utils/defender";
import { feedAroundRunners, followHealer } from "ba-sim/utils/healer";
import { stepAsideFromRunners, stepOffRunnerPaths, walkOffRunnerPaths, type RunnerGuard } from "ba-sim/utils/movement";
import { deathTickAfter, livingHealer, luredOntoRole, expectFood } from "ba-sim/utils/penance";
import { feedHeldByRunners, W3_EGGLESS_FOODS } from "ba-sim/presets";
import { AWAIT_SPAWN } from "ba-sim/tiles";

// by the trap, then on the 6s's path, same as W2 eggless
const BY_TRAP = tile(46, 36);
// With solo def, the 24s runner goes for food on (41,38) after the call change. Path southeast first so you don't bump
// it.
const EAST_OF_RESERVE_WAY = tile(42, 44);
const EAST_OF_RESERVE_WAY_LIMIT = 3;
const TWENTY_FOUR = 3;
// by the healer cave, out of runner paths
const BY_CAVE = tile(40, 46);
const CALL_CHANGE = 30.0;

// foods by spawn order, before and after the call change
const FIRST_CALL = [1, 6, 1];
const SECOND_CALL = [0, 0, 3];
// enough to feed until it dies
const UNTIL_DEAD = 99;
// watch standing runners too, e.g. an e 12s runner stuck by the cave wall may start moving
const GUARD: RunnerGuard = { wary: true };

/**
 * 1-6-1 (1-6-2 on tofu/worms), then 0-0-3 (0-0-2) after the call change. Catch the 12s after poisoning the 6s.
 * Don't bump runners, except the first one while pinning the 12s.
 */
export default healerScript({
  id: "w3-eggless-healer",
  name: "Eggless healer",
  role: "healer",
  waves: [3],
  formats: ["DuoAtt"],
  codes: [{ text: "W3 (24)\n1 6 1\n0 0 3", end: 43.8 }],
  *run(h) {
    expectFood(h, W3_EGGLESS_FOODS);
    h.keepCalling();
    yield* h.stockPoison();
    // leave as soon as you stock, call on the way. no runners until 6.0
    yield* h.startWalking(BY_TRAP);
    const firstCall = yield* h.hearCall();
    // dispenser stocks 9 tofu, 9 worms, 8 meat, so tofu/worms leave a spare for the 3rd healer
    const spare = Math.max(0, h.me.count(firstCall) - FIRST_CALL.reduce((sum, foods) => sum + foods, 0));
    const feed = (healerId: number, foods: number, guard = GUARD) =>
      feedAroundRunners(h, healerId, foods, { ...guard, deadline: CALL_CHANGE });
    const walkUntil = (to: Tile, seconds: number) =>
      walkOffRunnerPaths(h, to, Math.max(0, waveTick(seconds - h.time)), GUARD);
    yield* h.waitUntilTime(2.4);
    yield* walkUntil(BY_TRAP, 6.6);
    yield* h.waitUntilTime(6.6);
    yield* walkUntil(AWAIT_SPAWN, 9.0);
    yield* feed(1, FIRST_CALL[0]!);
    yield* walkToCatchTwelve(h);
    yield* h.waitUntilTime(12.0);
    yield* feed(2, FIRST_CALL[1]!, twelvesGuard(h));
    yield* walkOffRunnerPaths(h, BY_CAVE, undefined, GUARD);
    const thirdFed = yield* feed(3, FIRST_CALL[2]! + spare);
    const secondCall = [...SECOND_CALL];
    secondCall[2] = Math.max(0, secondCall[2]! - Math.max(0, thirdFed - FIRST_CALL[2]!));
    // no call right after it changes, guess until def calls
    yield* followHealer(h, TWENTY_FOUR, () => h.heard !== firstCall, GUARD);
    yield* h.waitUntil(() => h.heard !== firstCall, Infinity);
    const food = guessPoison(h, firstCall);
    if (!collectorBlocksWest(h) && h.me.position.x < EAST_OF_RESERVE_WAY.x) {
      // wait for runners to pass before leaving
      yield* holdForRunners(h, () => feedHeldByRunners(h, TWENTY_FOUR, food(), GUARD));
      yield* walkOffRunnerPaths(h, EAST_OF_RESERVE_WAY, EAST_OF_RESERVE_WAY_LIMIT, GUARD);
    }
    for (const [i, foods] of secondCall.entries()) {
      // if it spawned on the call change, it missed its first call food, so feed until it dies
      const late = (h.game.healers.find(({ id }) => id === i + 1)?.spawnedOn ?? 0) >= waveTick(CALL_CHANGE);
      if (foods > 0 || late) {
        yield* feedAroundRunners(h, i + 1, late ? UNTIL_DEAD : foods, { ...GUARD, food });
      }
    }
    for (const { id } of h.game.healers) {
      while (outlivesWaveEnd(h, id)) {
        yield* feedAroundRunners(h, id, 1, { ...GUARD, food });
      }
    }
    yield* walkOffRunnerPaths(h, BY_CAVE, undefined, GUARD);
  },
});

// go here after poisoning the 6s, often catches and pins the 12s if it's on coll. still poisoned on time if not
const CATCH_TWELVE = tile(39, 46);
const CATCH_WALK_LIMIT = 30;
// 2s of the catch tile, next to the 12s if it went for a def on (39,43)
const BESIDE_DEFENDERS_TWELVE = tile(39, 44);

// If the 12s lures on def, it may not come to you, so stop on the way and feed it. If def is south of the catch tile,
// step south first so runners don't hold up the feed.
function* walkToCatchTwelve(h: HealerApi): ScriptSteps {
  const onDefender = () => {
    const twelve = livingHealer(h, 2);
    return twelve !== undefined && luredOntoRole(h, twelve, "defender");
  };
  for (let ticks = 0; ticks < CATCH_WALK_LIMIT && !sameTile(h.me.position, CATCH_TWELVE) && !onDefender(); ticks++) {
    yield* stepOffRunnerPaths(h, CATCH_TWELVE, twelvesGuard(h));
  }
  const defenderSouth = h.game
    .players("defender")
    .some(({ position }) => chebyshev(position, BESIDE_DEFENDERS_TWELVE) <= 1);
  if (onDefender() && defenderSouth) {
    yield* stepOffRunnerPaths(h, BESIDE_DEFENDERS_TWELVE, twelvesGuard(h));
  }
}

// pinning the 12s this close to the catch tile can bump the first runner
const PIN_REACH = 2;

// 12s healer often walks along the 12s runner's path, so only avoid tiles on the tick the runner steps on them. Bumping
// the first runner during the pin is fine.
function twelvesGuard(h: HealerApi): RunnerGuard {
  const pinning = () => chebyshev(h.me.position, CATCH_TWELVE) <= PIN_REACH;
  return { timed: true, anyReaim: true, ignore: ({ id }) => id === 1 && pinning() };
}

// stand still while held, but step aside for runners about to walk into you
function* holdForRunners(h: HealerApi, held: () => boolean): ScriptSteps {
  while (held()) {
    const aside = stepAsideFromRunners(h, [], GUARD);
    yield* aside === null ? h.wait() : h.send(aside);
  }
}

// latest expected end
const WAVE_END = waveTick(46.2);

// whether it outlives the latest planned end, e.g. its foods were late
function outlivesWaveEnd(h: HealerApi, healerId: number): boolean {
  const healer = livingHealer(h, healerId);
  const heard = h.heard;
  return (
    healer !== undefined && heard !== null && h.me.count(heard) > 0 && deathTickAfter(healer, 0, h.game.tick) > WAVE_END
  );
}
