import { healerScript, tile, type HealerApi, type ScriptSteps, type Tile } from "ba-sim";
import { chebyshev, sameTile, waveTick } from "ba-sim/utils/basics";
import { guessPoison } from "ba-sim/utils/calls";
import { collectorBlocksWest } from "ba-sim/utils/defender";
import { feedAroundRunners, followHealer } from "ba-sim/utils/healer";
import { stepAsideFromRunners, stepOffRunnerPaths, walkOffRunnerPaths, type RunnerGuard } from "ba-sim/utils/movement";
import { deathAfter, livingHealer, luredOntoRole } from "ba-sim/utils/penance";
import { feedHeldByRunners } from "ba-sim/presets";
import { AWAIT_SPAWN } from "ba-sim/tiles";

// the W2 eggless healer's spots: by the trap, then the 6s healer's path
const BY_TRAP = tile(46, 36);
// after the 6s healer's poison, where the healer often catches the 12s healer and pins it if it lures onto the blocking
// collector. Elsewhere, the 12s still gets poisoned on time
const CATCH_TWELVE = tile(39, 46);
const CATCH_WALK_LIMIT = 30;
// 2 tiles south of the catch tile, beside a 12s healer that went to a defender on (39,43)
const BESIDE_DEFENDERS_TWELVE = tile(39, 44);
// With the solo defender, the 24s runner goes for food at (41,38) after the call change. The healer heads out
// south-east to the 24s healer first, so it doesn't bump the runner into a hard crash there.
const EAST_OF_RESERVE_WAY = tile(42, 44);
const EAST_OF_RESERVE_WAY_LIMIT = 3;
const TWENTY_FOUR = 3;
// out of the runners' way by the healer cave
const BY_CAVE = tile(40, 46);
const CALL_CHANGE = 30.0;
// the latest end expected
const WAVE_END = waveTick(46.2);

// foods per healer by spawn order, before and after the call change
const FIRST_CALL = [1, 6, 1];
const SECOND_CALL = [0, 0, 3];
// enough foods to keep feeding a healer until it dies
const UNTIL_DEAD = 99;
// runners standing out of the trap food's sight set off for it, e.g. an east 12s runner stuck by the cave wall
const GUARD: RunnerGuard = { wary: true };
// how far from the catch tile the 12s healer's pin can bump the first runner
const PIN_REACH = 2;

/**
 * Feeds 1-6-1 (1-6-2 on tofu or worms), then 0-0-3 (0-0-2) after the call change. Waits to catch the 12s healer after
 * the 6s healer's poison. Feeds and walks hold while the next steps would block a runner, except the first runner
 * during the 12s healer's pin.
 */
export default healerScript({
  id: "w3-eggless-healer",
  name: "Eggless healer",
  role: "healer",
  waves: [3],
  formats: ["DuoAtt"],
  codes: [{ text: "W3 (24)\n1 6 1\n0 0 3", end: 43.8 }],
  *run(h) {
    h.keepCalling();
    yield* h.stockPoison();
    // walks off as soon as it stocks and calls on the way, as in other waves; no runner is out before 6.0
    yield* h.send(h.clicks.walk(BY_TRAP));
    const firstCall = yield* h.hearCall();
    // the dispenser stocks 9 tofu, 9 worms and 8 meat, so tofu and worms leave a spare for the 3rd healer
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
    // the heard call blanks when the call changes. The food is a guess until the defender calls
    yield* followHealer(h, TWENTY_FOUR, () => h.heard !== firstCall, GUARD);
    yield* h.waitUntil(() => h.heard !== firstCall, Infinity);
    const food = guessPoison(h, firstCall);
    if (!collectorBlocksWest(h) && h.me.position.x < EAST_OF_RESERVE_WAY.x) {
      // leaves when the feed would, which waits for runners setting off past the player
      yield* holdForRunners(h, () => feedHeldByRunners(h, TWENTY_FOUR, food(), GUARD));
      yield* walkOffRunnerPaths(h, EAST_OF_RESERVE_WAY, EAST_OF_RESERVE_WAY_LIMIT, GUARD);
    }
    for (const [i, foods] of secondCall.entries()) {
      // a healer that spawned at the call change missed its first call food, so it's fed until it dies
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

// The 12s healer often walks along the 12s runner's way to the trap food, so a tile counts only for the tick the runner
// would step onto it. The pin by the catch tile can bump the first runner.
function twelvesGuard(h: HealerApi): RunnerGuard {
  const pinning = () => chebyshev(h.me.position, CATCH_TWELVE) <= PIN_REACH;
  return { timed: true, anyReaim: true, ignore: ({ id }) => id === 1 && pinning() };
}

// The 12s healer lured onto the defender may not come by, so the healer stops on the way to feed it at once. With the
// defender south of the catch tile, it steps south first, since a feed from the catch tile would hold for runners.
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

// stands still while held, stepping aside from runners about to walk into the player, standing ones included
function* holdForRunners(h: HealerApi, held: () => boolean): ScriptSteps {
  while (held()) {
    const aside = stepAsideFromRunners(h, [], GUARD);
    yield* aside === null ? h.wait() : h.send(aside);
  }
}

// a healer whose foods came late outlives the latest planned end
function outlivesWaveEnd(h: HealerApi, healerId: number): boolean {
  const healer = livingHealer(h, healerId);
  const heard = h.heard;
  return (
    healer !== undefined && heard !== null && h.me.count(heard) > 0 && deathAfter(healer, 0, h.game.tick) > WAVE_END
  );
}
