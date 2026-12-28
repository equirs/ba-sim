import { stopWhen } from "../basics/each-tick";
import type { HealerView, PlayerApi, Role, ScriptSteps, Tile } from "../../core/api";
import { chebyshev, sameTile, tile } from "../../core/tile";
import { eachTick } from "../basics/each-tick";
import { dodged, moves, newDodge } from "../movement/rp-dodge";
import { outlivesPoison } from "../penance/poison";
import { livingHealer } from "../penance/last-seen";
import { chatCalls, heardChat } from "./chat-calls";
import { followsMe, luredOnto } from "../penance/healer-targets";

/**
 * What a player types after taking an rp healer's aggro, so the healer player comes to repoison it.
 *
 * @category Rp calls
 */
export const RP_ME = "rp me";

/**
 * Returns the healer following the player that poison won't kill by the tick, judged by its hp bar.
 *
 * @category Rp calls
 */
export function rpHealerOn(p: PlayerApi, byTick: number): HealerView | undefined {
  return p.game.healers.find(
    (healer) => !healer.dying && followsMe(p, healer) && outlivesPoison(healer, p.game.tick, byTick),
  );
}

// how long the healer player answers an "rp me" call
const CALL_TICKS = 25;
// a healer this close to the caller is likely the one they called for, when none follows them
const NEAR_CALLER = 6;

/**
 * Returns the healers teammates recently called "rp me" for which poison still won't kill by the tick:
 * the one following the caller, or else the one nearest to them.
 */
export function calledRps(p: PlayerApi, byTick: number): HealerView[] {
  const calls = chatCalls(p, RP_ME, { mine: false, withinTicks: CALL_TICKS });
  const living = p.game.healers.filter((healer) => !healer.dying && outlivesPoison(healer, p.game.tick, byTick));
  return calls.flatMap(({ from }) => {
    const caller = p.game.player(from).position;
    const near = living
      .filter(({ position }) => chebyshev(position, caller) <= NEAR_CALLER)
      .sort((a, b) => chebyshev(a.position, caller) - chebyshev(b.position, caller));
    const healer = living.find((each) => luredOnto(p, each, caller)) ?? near[0];
    return healer === undefined ? [] : [healer];
  });
}

/**
 * Returns whether a teammate in the role, other than the player, called "rp me".
 *
 * @category Rp calls
 */
export function rpCalledBy(p: PlayerApi, role: Role): boolean {
  return heardChat(p, RP_ME, { role, mine: false });
}

// the ticks the healer player gets to show they're on the way, by closing in on the healer
const ON_THE_WAY_TICKS = 3;
const CLOSING = 2;
// don't call an rp if the player healer is already close by
const THERE = 3;

/**
 * Returns a check, to call each tick an rp healer follows the player, that types "rp me" once the healer player isn't
 * on the way to it already.
 */
export function rpCall(p: PlayerApi): (healer: HealerView) => void {
  let called = false;
  const distances: number[] = [];
  return (healer) => {
    const healerPlayer = p.game.players("healer")[0];
    if (called || healerPlayer === undefined) {
      return;
    }
    const distance = chebyshev(healerPlayer.position, healer.position);
    distances.push(distance);
    const earlier = distances.at(-1 - ON_THE_WAY_TICKS);
    if (earlier !== undefined && distance > THERE && earlier - distance < CLOSING) {
      called = true;
      p.chat(RP_ME);
      p.note(`called the ${healer.id}'s rp`);
    }
  };
}

// The pull into the cubby east of the east cannon, (42,31). Wait south of the cannon for the healer to close in, then
// step onto the ramp so it walks along the ramp's south edge. Last, stand where it rounds the corner into the cubby
const CUBBY_WAIT = tile(42, 29);
const ON_RAMP = tile(41, 31);
// penance can't reach it, so the player holds the healer there without a spray
const CUBBY_HOLD = tile(42, 33);
// how close the healer comes before the player steps onto the ramp
const CLOSE_ENOUGH = 3;

/**
 * Pulls the healer to the hold tile, by default the cubby east of the east cannon, and holds it there until it's fed,
 * it dies, it stops following or the time passes. Calls "rp me" unless the healer player is on the way. Returns whether
 * the player called.
 */
export function* bringRpHealer(
  p: PlayerApi,
  healerId: number,
  { until, holdOn }: Pick<RpLures, "until" | "holdOn">,
): ScriptSteps<boolean> {
  const healer = () => livingHealer(p, healerId);
  const foods = healer()?.foodsEaten ?? 0;
  const held = () => {
    const now = healer();
    return now !== undefined && now.foodsEaten === foods && p.time < until;
  };
  const close = () => chebyshev(healer()?.position ?? p.me.position, p.me.position) <= CLOSE_ENOUGH;
  const call = rpCall(p);
  p.note(`brought the ${healerId}'s rp`);
  yield* eachTick(
    () => {
      const now = healer();
      if (now !== undefined && held()) {
        call(now);
      }
    },
    holdOn === undefined ? pullIntoCubby(p, held, close) : pullTo(p, holdOn, held),
  );
  return calledRp(p);
}

function calledRp(p: PlayerApi): boolean {
  return heardChat(p, RP_ME, { mine: true });
}

/**
 * When an attacker brings rp healers to the cannon.
 *
 * @category Rp calls
 */
export interface RpLures {
  /** The time from which a healer following the player gets brought. */
  readonly from: number;
  /** The tick poison must kill the healer by, or it needs an rp. */
  readonly byTick: number;
  /** The time the player stops holding one. */
  readonly until: number;
  /** Where the player holds it, out of its reach, instead of the cubby east of the east cannon. */
  readonly holdOn?: Tile;
}

/**
 * Runs the attacker's fight, abandoning it to bring a lured rp healer to the cannon unless the other
 * attacker did as well. Without an rp call, e.g. when the healer player rps it on the way, the player resumes fighting.
 * Returns whether the player called "rp me", after which the other attacker fights the remaining penance.
 *
 * @category Rp calls
 */
export function* fightOrBringRps(
  p: PlayerApi,
  { from, byTick, ...hold }: RpLures,
  fight: (resumed: boolean) => ScriptSteps,
): ScriptSteps<boolean> {
  let rp: HealerView | undefined;
  // past the hold's end, bringing one ends on the same tick, which would repeat forever
  const inTime = () => p.time >= from && p.time < hold.until;
  const takesRp = () => inTime() && !rpCalledBy(p, "attacker") && (rp = rpHealerOn(p, byTick)) !== undefined;
  let steps = fight(false);
  while (yield* stopWhen(takesRp, steps)) {
    if (yield* bringRpHealer(p, rp!.id, hold)) {
      return true;
    }
    steps = fight(true);
  }
  return false;
}

function* pullIntoCubby(p: PlayerApi, held: () => boolean, close: () => boolean): ScriptSteps {
  yield* walkWhile(p, CUBBY_WAIT, held);
  yield* p.waitUntil(() => !held() || close(), Infinity);
  yield* walkWhile(p, ON_RAMP, held);
  yield* walkWhile(p, CUBBY_HOLD, held);
  yield* p.waitUntil(() => !held(), Infinity);
}

function* pullTo(p: PlayerApi, at: Tile, held: () => boolean): ScriptSteps {
  yield* walkWhile(p, at, held);
  yield* p.waitUntil(() => !held(), Infinity);
}

function* walkWhile(p: PlayerApi, to: Tile, going: () => boolean): ScriptSteps {
  if (!going()) {
    return;
  }
  yield* p.startWalking(to);
  yield* p.waitUntil(() => !going() || sameTile(p.me.position, to), Infinity);
}

/**
 * Runs the steps, walking around an rp healer that follows the player so it can't spray them on the way, e.g. a
 * collector's run to the converter and the hopper. Calls "rp me" for it unless the healer player is on the way.
 *
 * @category Rp calls
 */
export function* dodgeRpHealers<T>(p: PlayerApi, byTick: number, steps: ScriptSteps<T>): ScriptSteps<T> {
  const call = rpCall(p);
  const dodge = newDodge();
  let next = steps.next();
  while (next.done !== true) {
    const sent = next.value;
    if (sent.some(moves)) {
      dodge.held = sent.filter(moves);
      dodge.detour = null;
    }
    const healer = rpHealerOn(p, byTick);
    if (healer !== undefined) {
      call(healer);
    }
    next = steps.next(yield dodged(p, dodge, sent, healer));
  }
  return next.value;
}
