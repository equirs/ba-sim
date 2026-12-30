import {
  healerScript,
  tile,
  type HealerApi,
  type PoisonFood,
  type RunnerView,
  type ScriptSteps,
  type Tile,
} from "ba-sim";
import { sameTile, waveTick } from "ba-sim/utils/basics";
import { guessPoison, waitForChattedEgg } from "ba-sim/utils/calls";
import { feedAroundRunners, feedBlocking, followHealer } from "ba-sim/utils/healer";
import { walkOffRunnerPaths, type RunnerGuard } from "ba-sim/utils/movement";
import { deathTickAfter, livingHealer, seenMoves, expectFood } from "ba-sim/utils/penance";
import { EAST_TRAP, HEALER_SPAWN } from "ba-sim/tiles";
import { POISON_INTERVAL_TICKS } from "ba-sim/mechanics";
import { W3_EARLIES_FOODS } from "ba-sim/presets";

// where to stand
const BY_TRAP = tile(46, 37);
const SIXES_PATH = tile(44, 41);
// near runner cave, keeps red's trap food in render distance of runners
const BY_CAVE = tile(40, 46);
const CALL_CHANGE = 30.0;

// first call foods, by spawn order
const FIRST_CALL = [1, 6, 1];

interface Plan {
  readonly guard: RunnerGuard;
  // extra first call food for the 24s
  readonly spare: number;
  readonly walkUntil: (to: Tile, seconds: number) => ScriptSteps;
}

/** 1-6-1 (1-6-2 on tofu/worms), don't bump runners. After the call change, only feed healers that would outlive 42.0 */
export default healerScript({
  id: "w3-earlies-healer",
  name: "Earlies healer",
  role: "healer",
  waves: [3],
  formats: ["DuoAtt"],
  codes: [{ text: "W3 (24)\n1 6 1\n0 0 3", end: 42.0 }],
  *run(h) {
    expectFood(h, W3_EARLIES_FOODS);
    h.keepCalling();
    yield* h.stockPoison();
    // leave as soon as you stock, call on the way. no runners until 6.0
    yield* h.startWalking(BY_TRAP);
    // strat depends on first egg and poison calls, which change at 30.6
    const egg = yield* waitForChattedEgg(h);
    const guard = guardFor(h, egg);
    const firstCall = yield* h.hearCall();
    const plan: Plan = {
      guard,
      // dispenser stocks 9 tofu, 9 worms, 8 meat, so tofu/worms leave a spare for the 24s
      spare: Math.max(0, h.me.count(firstCall) - FIRST_CALL.reduce((sum, foods) => sum + foods, 0)),
      walkUntil: (to, seconds) => walkOffRunnerPaths(h, to, Math.max(0, waveTick(seconds - h.time)), guard),
    };
    yield* h.waitUntilTime(2.4);
    yield* plan.walkUntil(BY_TRAP, 6.6);
    yield* h.waitUntilTime(6.6);
    yield* plan.walkUntil(SIXES_PATH, 8.4);
    yield* h.waitUntilTime(8.4);
    yield* feedAroundRunners(h, 1, FIRST_CALL[0]!, { deadline: CALL_CHANGE, ...guard });
    yield* egg === "blue-egg" ? blockReserves(h, plan, firstCall) : feedReserves(h, plan, firstCall);
    yield* h.waitUntil(() => h.heard !== firstCall, Infinity);
    // On blue, the 24s can heal runner 3 at the cave mouth, so watch standing runners too. Feeding from right
    // beside a runner's path is fine, it doesn't break anything.
    const lateKeepOff = egg === "blue-egg" ? { keepOff: () => "holding" as const } : {};
    const lateGuard = { ...guard, ...lateKeepOff, food: guessPoison(h, firstCall) };
    // Only feed healers that would outlive the check, the rest aren't worth bumping runners for. Last healer first, it
    // has the least poison time left.
    for (const { id } of [...h.game.healers].reverse()) {
      while (outlivesWaveEnd(h, id) && h.me.count(lateGuard.food()) > 0) {
        yield* feedBlocking(h, id, 1, lateGuard);
      }
    }
    yield* walkOffRunnerPaths(h, BY_CAVE, undefined, lateGuard);
  },
});

// Which runners to avoid bumping. On blue, runners get lured past your spots, so standing ones count too. On red, 30s
// and 36s runners die at spawn. 4th runner doesn't matter on green/blue, 3rd doesn't on green.
function guardFor(h: HealerApi, egg: string): RunnerGuard {
  return { ...eggGuard(h, egg), plan: true };
}

const CANNON_KILLS_FROM = 30.0;
const GREEN_FREE_FROM = 3;

function eggGuard(h: HealerApi, egg: string): RunnerGuard {
  if (egg === "red-egg") {
    return { ignore: ({ spawnedOn }) => spawnedOn >= waveTick(CANNON_KILLS_FROM) };
  }
  if (egg === "blue-egg") {
    return { wary: true, ignore: ({ id }) => id >= h.game.runnersTotal, anyReaim: true };
  }
  // Green needs reserves at 24.0 and 36.0, which only depends on runners 1 and 2. 12s healer has to die by 24.0, so
  // follow it right behind runner 2.
  return { ignore: ({ id }) => id >= GREEN_FREE_FROM, timed: true, lure: greenLure(h) };
}

const SOUTH_WEST_OF_HEALER_SPAWN = tile(HEALER_SPAWN.x - 2, HEALER_SPAWN.y - 2);
const TWELVE_SECOND = 2;
const LURE_DROP = 17.4;

// Def drops 1 food 2sw of healer spawn at 17.4 if 6s is s and 12s is e or s, which holds the 12s until the 36s spawn.
// You can't see the drop at first, so assume it's there until the 12s reaches it.
function greenLure(h: HealerApi): (runner: RunnerView) => Tile {
  let reached = false;
  return ({ id, position, freeMovements }) => {
    reached ||= id === TWELVE_SECOND && sameTile(position, SOUTH_WEST_OF_HEALER_SPAWN);
    const [sixFirst] = seenMoves(h, 1);
    const dropped = sixFirst === "south" && h.time >= LURE_DROP && freeMovements[0] !== "west";
    return id === TWELVE_SECOND && dropped && !reached ? SOUTH_WEST_OF_HEALER_SPAWN : EAST_TRAP;
  };
}

const TWELVES_SPAWN_SIDE = tile(41, 45);
const RESERVE_SPAWN_SIDE = tile(43, 44);
const RESERVE = 3;

// blue: feed 12s and 24s beside the healer spawn, block them if they head for the def. 24s only ever targets you
// or the def
function* blockReserves(h: HealerApi, { guard, spare, walkUntil }: Plan, firstCall: PoisonFood): ScriptSteps {
  yield* walkUntil(TWELVES_SPAWN_SIDE, 12.0);
  yield* h.waitUntilTime(12.0);
  yield* feedBlocking(h, 2, FIRST_CALL[1]!, { deadline: CALL_CHANGE, ...guard });
  yield* walkOffRunnerPaths(h, RESERVE_SPAWN_SIDE, undefined, guard);
  yield* feedBlocking(h, RESERVE, FIRST_CALL[2]! + spare, { deadline: CALL_CHANGE, ...guard });
  yield* followReserve(h, guard, firstCall);
}

// stay on the 24s to feed it next call, unless poison kills it in time
function followReserve(h: HealerApi, guard: RunnerGuard, firstCall: PoisonFood): ScriptSteps {
  return followHealer(h, RESERVE, () => h.heard !== firstCall || !outlivesWaveEnd(h, RESERVE), guard);
}

// subtracting one poison splat as health bar reading may be off
const LAST_SAFE_DEATH = waveTick(42.0) - POISON_INTERVAL_TICKS;

// whether it outlives the 42.0 check, e.g. first food was late (27.6)
function outlivesWaveEnd(h: HealerApi, healerId: number): boolean {
  const healer = livingHealer(h, healerId);
  return healer !== undefined && deathTickAfter(healer, 0, h.game.tick) > LAST_SAFE_DEATH;
}

const TWELVES_PATH = tile(42, 43);
const WAIT_FOR_RESERVE = tile(41, 44);

// red: meet the 12s on its path, then by the cave for the 24s
function* feedReserves(h: HealerApi, { guard, spare, walkUntil }: Plan, firstCall: PoisonFood): ScriptSteps {
  const feed = (healerId: number, foods: number) =>
    feedAroundRunners(h, healerId, foods, { deadline: CALL_CHANGE, ...guard });
  yield* walkUntil(TWELVES_PATH, 12.0);
  yield* h.waitUntilTime(12.0);
  yield* feed(2, FIRST_CALL[1]!);
  yield* walkUntil(WAIT_FOR_RESERVE, 20.4);
  yield* h.waitUntilTime(20.4);
  yield* walkOffRunnerPaths(h, BY_CAVE, undefined, guard);
  yield* feed(RESERVE, FIRST_CALL[2]! + spare);
  yield* followReserve(h, guard, firstCall);
}
