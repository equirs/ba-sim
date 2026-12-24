import type { HealerApi, HealerView, PoisonFood, ScriptSteps, Tile } from "../../core/api";
import { chebyshev } from "../../core/tile";
import { TICK, waveTick } from "../../core/time";
import { stopWhen } from "../../utils/basics/each-tick";
import { typedTime } from "../../utils/wave-end/wave-end";
import { hideForSpawn, spawnHideDue } from "../../utils/penance/spawn-timing";
import { HEALER_DISPENSER } from "../../tiles";
import { deathTick, regenOn, type PoisonTracker } from "../../utils/penance/poison";
import { deathAfterEstimate, estimates, spawnTicks, unseenDeaths } from "../../utils/penance/reserves";
import { foodsEaten, hasDied } from "../../utils/penance/last-seen";
import { stepOffRunnerPaths } from "../../utils/movement/moving";
import { feedNear, healerNear } from "../../utils/healer/code-feeding";

const TWELVE = 2;
const EIGHTEEN = 3;
// a healer dying before one of these spawn checks brings out the 8th: the 66.0 if it can, else at least the 72.0
const EIGHTH_SPAWNS = [66.0, 72.0];
// the healers alive at once on wave 9, out of 8
const HEALER_CAP = 6;
// the 12s's foods all wave by the second call's code, 2(36)
const TWELVE_FOODS = 3;
// 2 extra foods on the 18s bring a 66.0 spawn most of the time
const MOST_FOODS = 3;
const SPAWN_INTERVAL = 10;
// how far the player feeds the healer from, rather than walk up to it first
const FEED_REACH = 4;

/** Returns the tick of the first spawn check at or after the time, as stalls shift them. */
export function spawnCheckFrom(h: HealerApi, seconds: number): number {
  const at = waveTick(seconds);
  const next = h.game.nextSpawnCheck;
  return at <= next ? next : next + Math.ceil((at - next) / SPAWN_INTERVAL) * SPAWN_INTERVAL;
}

/** The healer to kill for the 8th's spawn, and the foods in a row it needs once the player reaches it. */
export interface EighthKill {
  readonly id: number;
  readonly foods: number;
}

/**
 * Returns the healer to kill for the 8th's spawn, from the player's position: the 12s with at least the code's rps,
 * before the 66.0 check or else the 72.0. The 18s takes extra food only when the 12s is too far to feed and still reach
 * the dispenser by the tick, e.g. by the ranger cave. Null once a healer dies before the check without more food, or
 * when none can.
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

interface KillPlan {
  readonly id: number;
  readonly check: number;
  readonly call: PoisonFood;
  readonly dispenserBy: number;
}

// the fewest foods that kill the healer before the check, if the player can feed them and reach the dispenser in time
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
  // the player runs 2 tiles a tick, and feeds from beside the healer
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

/** A living healer as the player knows it: in view now, or alive where the player last saw it. */
interface KnownHealer {
  readonly healer: HealerView;
  readonly seenOn: number;
}

// the living healer in view, or where the player last saw it alive, e.g. a narnia out of render distance
function knownHealer(h: HealerApi, id: number): KnownHealer | undefined {
  const inView = h.game.healer(id);
  const seen = inView === undefined ? h.game.lastSeenHealer(id) : { healer: inView, seenOn: h.game.tick };
  if (seen === undefined || seen.healer.dying || seen.healer.zombie || (inView === undefined && hasDied(h, id))) {
    return undefined;
  }
  return seen;
}

/**
 * Returns the tick the 8th comes out on with no more food, as the player works it out from the healers alive, those out
 * of view too, or Infinity.
 */
function eighthSpawn(h: HealerApi, tracker: PoisonTracker): number {
  const estimate = estimates(h, tracker);
  const living = h.game.healers.filter(({ dying }) => !dying);
  const death = (healer: HealerView) =>
    healer.zombie ? Infinity : deathAfterEstimate(estimate(healer), 0, h.game.tick);
  const deaths = [...living.map(death), ...unseenDeaths(h, tracker)];
  return spawnTicks(h.game, deaths, HEALER_CAP)[0] ?? Infinity;
}

// the healer's death on its counted poison from when it was last seen, with the foods fed one a tick after `from`
function deathWith(
  tracker: PoisonTracker,
  { healer, seenOn }: KnownHealer,
  { from, foods = 0 }: { readonly from: number; readonly foods?: number },
): number {
  const fedOn = Array.from({ length: foods }, (_, i) => from + 1 + i);
  return deathTick(tracker.estimate(healer), seenOn, (tick) => regenOn(healer, tick), fedOn);
}

/**
 * Walks to the healer {@link eighthKill} picks and feeds it a food at a time, planning again after each, until a healer
 * dies before the check or none can in time.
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
    // a feed that can't start returns at once
    if (h.game.tick === tick) {
      yield* h.wait();
    }
  }
}

/**
 * Returns a check to run each tick that calls the 8th's spawn in friends chat (e.g. "60sp") once the player counts it
 * out before the 66.0 check, which the team otherwise waits for.
 */
export function earlyEighthCall(h: HealerApi): () => void {
  let called = h.game.healersOut >= h.game.healersTotal;
  return () => {
    if (called || h.game.healersOut < h.game.healersTotal) {
      return;
    }
    called = true;
    // a spawn counted out of view comes at the latest check
    const check = h.game.nextSpawnCheck - SPAWN_INTERVAL;
    if (check < waveTick(EIGHTH_SPAWNS[0]!)) {
      h.chat(`${typedTime(check)}sp`);
    }
  };
}

// the spawn check that brings out the 8th once the 66.0 check passed without it, or null
function laterEighthCheck(h: HealerApi, tracker: PoisonTracker): number | null {
  if (h.game.healersOut >= h.game.healersTotal || h.game.nextSpawnCheck <= waveTick(EIGHTH_SPAWNS[0]!)) {
    return null;
  }
  const eighth = eighthSpawn(h, tracker);
  return Number.isFinite(eighth) ? eighth : null;
}

// whether the player has to leave for the tile now to be out of the spawn's sight on the check, and gets there in time
function hideDue(h: HealerApi, check: number, spot: Tile): boolean {
  const seconds = check * TICK;
  const reaches = h.time + Math.ceil(chebyshev(h.me.position, spot) / 2) * TICK <= seconds;
  return h.time < seconds && reaches && spawnHideDue(h, seconds, spot);
}

/**
 * Runs the spam, and once the 66.0 check passes without the 8th, calls the check that brings it (e.g. "72sp") and steps
 * onto the tile out of the spawn's sight in time for it, if the player can, so the 8th lures onto the main.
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
