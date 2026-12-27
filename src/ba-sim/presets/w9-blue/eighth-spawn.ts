import type { HealerApi, HealerView, PoisonFood, ScriptSteps, Tile } from "../../core/api";
import { chebyshev } from "../../core/tile";
import { TICK, waveTick } from "../../core/time";
import { stopWhen } from "../../utils/basics/each-tick";
import { typedTime } from "../../utils/wave-end/wave-end";
import { hideForSpawn, spawnHideDue } from "../../utils/penance/spawn-timing";
import { HEALER_DISPENSER } from "../../tiles";
import { deathTick, regenOn, type PoisonTracker } from "../../utils/penance/poison";
import { deathAfterEstimate, estimates, spawnTicks, unseenDeathTicks } from "../../utils/penance/reserves";
import { foodsEaten, hasDied } from "../../utils/penance/last-seen";
import { stepOffRunnerPaths } from "../../utils/movement/moving";
import { feedNear, healerNear } from "../../utils/healer/code-feeding";
import { SPAWN_INTERVAL_TICKS } from "../../mechanics";

/** Returns the tick of the first spawn check at or after this time, stalls can shift them. */
export function spawnCheckFrom(h: HealerApi, seconds: number): number {
  const at = waveTick(seconds);
  const next = h.game.nextSpawnCheckTick;
  return at <= next ? next : next + Math.ceil((at - next) / SPAWN_INTERVAL_TICKS) * SPAWN_INTERVAL_TICKS;
}

/** Who to kill to bring out the 8th, and how many foods in a row it needs once you get there. */
export interface EighthKill {
  readonly id: number;
  readonly foods: number;
}

const TWELVE = 2;
const EIGHTEEN = 3;
// the 8th comes out if a healer dies before one of these checks, 66.0 if possible, otherwise 72.0
const EIGHTH_SPAWNS = [66.0, 72.0];

/**
 * Returns who to kill to bring out the 8th. Usually the 12s, with at least the code's rps, before the 66.0 check or
 * otherwise the 72.0. Only use the 18s if the 12s is too far away to feed and still make the dispenser, e.g. by the
 * ranger cave.
 * Null if a healer will already die in time without more food, or if nobody can.
 */
export function eighthKill(
  h: HealerApi,
  tracker: PoisonTracker,
  call: PoisonFood,
  dispenserBy: number,
): EighthKill | null {
  if (h.game.healersOut >= h.game.healersTotal) {
    return null;
  }
  const eighth = eighthSpawn(h, tracker);
  const checks = EIGHTH_SPAWNS.map((seconds) => spawnCheckFrom(h, seconds));
  const plans = [TWELVE, EIGHTEEN].flatMap((id) => checks.map((check) => ({ id, check, call, dispenserBy })));
  for (const plan of plans) {
    if (eighth <= plan.check) {
      return null;
    }
    const kill = killBefore(h, tracker, plan);
    if (kill !== null) {
      return kill;
    }
  }
  return null;
}

/**
 * When the 8th spawns with no more food, going by who should still be alive (including healers you can't see), or
 * Infinity.
 */
function eighthSpawn(h: HealerApi, tracker: PoisonTracker): number {
  const estimate = estimates(h, tracker);
  const living = h.game.healers.filter(({ dying }) => !dying);
  const death = (healer: HealerView) =>
    healer.zombie ? Infinity : deathAfterEstimate(estimate(healer), 0, h.game.tick);
  const deaths = [...living.map(death), ...unseenDeathTicks(h, tracker)];
  return spawnTicks(h.game, deaths)[0] ?? Infinity;
}

interface KillPlan {
  readonly id: number;
  readonly check: number;
  readonly call: PoisonFood;
  readonly dispenserBy: number;
}

// 12s's total foods by second call, 2(36)
const TWELVE_FOODS = 3;
// 2 extra on the 18s usually brings a 66.0 spawn
const MOST_FOODS = 3;

// fewest foods that kill it before the check, if you have time to feed it and make the dispenser
function killBefore(
  h: HealerApi,
  tracker: PoisonTracker,
  { id, check, call, dispenserBy }: KillPlan,
): EighthKill | null {
  const known = knownHealer(h, id);
  if (known === undefined) {
    return null;
  }
  const { position } = known.healer;
  // running 2 tiles a tick, feeding from beside the healer
  const from = h.game.tick + Math.ceil(Math.max(chebyshev(position, h.me.position) - 1, 0) / 2);
  const back = Math.ceil(chebyshev(position, HEALER_DISPENSER) / 2);
  const least = Math.max(id === TWELVE ? TWELVE_FOODS - foodsEaten(h, TWELVE) : 0, 1);
  for (let foods = least; foods <= Math.min(Math.max(MOST_FOODS, least), h.me.count(call)); foods++) {
    if (from + foods + back > dispenserBy) {
      return null;
    }
    if (deathWith(tracker, known, { from, foods }) < check) {
      return { id, foods };
    }
  }
  return null;
}

/** A living healer, either in view or where you last saw it. */
interface KnownHealer {
  readonly healer: HealerView;
  readonly seenOn: number;
}

function knownHealer(h: HealerApi, id: number): KnownHealer | undefined {
  const inView = h.game.healer(id);
  const seen = inView === undefined ? h.game.lastSeenHealer(id) : { healer: inView, seenOn: h.game.tick };
  if (seen === undefined || seen.healer.dying || seen.healer.zombie || (inView === undefined && hasDied(h, id))) {
    return undefined;
  }
  return seen;
}

// when it dies going by poison since you last saw it, plus this many foods, one a tick after `from`
function deathWith(
  tracker: PoisonTracker,
  { healer, seenOn }: KnownHealer,
  { from, foods = 0 }: { readonly from: number; readonly foods?: number },
): number {
  const fedOn = Array.from({ length: foods }, (_, i) => from + 1 + i);
  return deathTick(tracker.estimate(healer), seenOn, (tick) => regenOn(healer, tick), fedOn);
}

// feed from this far away instead of walking up to it first
const FEED_REACH = 4;

/**
 * Go to the healer {@link eighthKill} picks, feed it one at a time and re-check after each. Stops once a healer will
 * die before the check, or none can in time.
 */
export function* killForEighth(
  h: HealerApi,
  tracker: PoisonTracker,
  call: PoisonFood,
  dispenserBy: number,
): ScriptSteps {
  let noted: number | null = null;
  for (;;) {
    const kill = eighthKill(h, tracker, call, dispenserBy);
    const healer = kill === null ? undefined : knownHealer(h, kill.id)?.healer;
    if (healer === undefined) {
      return;
    }
    if (healer.id !== noted) {
      noted = healer.id;
      h.note(`feeds the ${healer.id * 6}s for the 8th`);
    }
    const tick = h.game.tick;
    yield* healerNear(h, healer.id, FEED_REACH)
      ? feedNear(h, healer.id, 1, { deadline: Infinity, reach: FEED_REACH })
      : stepOffRunnerPaths(h, healer.position, { plan: true });
    // feed didn't start, so nothing used up the tick
    if (h.game.tick === tick) {
      yield* h.wait();
    }
  }
}

/**
 * Checks each tick whether the 8th came out before 66.0 (going by your foods), and calls it in friends chat, e.g.
 * "60sp". Otherwise the team waits for 66.0.
 */
export function earlyEighthCall(h: HealerApi): () => void {
  let called = h.game.healersOut >= h.game.healersTotal;
  return () => {
    if (called || h.game.healersOut < h.game.healersTotal) {
      return;
    }
    called = true;
    // if you didn't see it spawn, it came on the latest check
    const check = h.game.nextSpawnCheckTick - SPAWN_INTERVAL_TICKS;
    if (check < waveTick(EIGHTH_SPAWNS[0]!)) {
      h.chat(`${typedTime(check)}sp`);
    }
  };
}

/**
 * Spam healers. If the 8th doesn't come at 66.0, call when it will (e.g. "72sp") and step out of its los in time so it
 * lures on main.
 */
export function* spamHidingFromEighth(
  h: HealerApi,
  tracker: PoisonTracker,
  spot: Tile,
  spam: () => ScriptSteps,
): ScriptSteps {
  let called: number | null = null;
  const due = (): boolean => {
    const check = laterEighthCheck(h, tracker);
    if (check !== null && check !== called) {
      called = check;
      h.chat(`${typedTime(check)}sp`);
    }
    return check !== null && hideDue(h, check, spot);
  };
  while (yield* stopWhen(due, spam())) {
    h.note(`hides from the ${typedTime(called!)}s spawn`);
    yield* hideForSpawn(h, called! * TICK, spot);
  }
}

// which check brings the 8th if it missed 66.0, or null
function laterEighthCheck(h: HealerApi, tracker: PoisonTracker): number | null {
  if (h.game.healersOut >= h.game.healersTotal || h.game.nextSpawnCheckTick <= waveTick(EIGHTH_SPAWNS[0]!)) {
    return null;
  }
  const eighth = eighthSpawn(h, tracker);
  return Number.isFinite(eighth) ? eighth : null;
}

// whether you need to leave now to be out of los on this check, and can make it
function hideDue(h: HealerApi, check: number, spot: Tile): boolean {
  const seconds = check * TICK;
  const reaches = h.time + Math.ceil(chebyshev(h.me.position, spot) / 2) * TICK <= seconds;
  return h.time < seconds && reaches && spawnHideDue(h, seconds, spot);
}
