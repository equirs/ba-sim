import type { Command, HealerView, PlayerApi, Role, ScriptSteps, Tile } from "../core/api";
import { chebyshev, sameTile, tile } from "../core/tile";
import { eachTick } from "./each-tick";
import { deathTick, poisonEstimate, regenOn } from "./poison";

/** What a player types after taking an rp healer's aggro, so the healer player comes to repoison it (user). */
export const RP_ME = "rp me";

function follows(p: PlayerApi, { target }: HealerView): boolean {
  return target?.kind === "player" && sameTile(target.position, p.me.position);
}

function outlives(p: PlayerApi, healer: HealerView, byTick: number): boolean {
  return deathTick(poisonEstimate(healer), p.game.tick, (tick) => regenOn(healer, tick)) > byTick;
}

/** Returns the healer following the player that poison won't kill by the tick, from its health bar. */
export function rpHealerOn(p: PlayerApi, byTick: number): HealerView | undefined {
  return p.game.healers.find((healer) => !healer.dying && follows(p, healer) && outlives(p, healer, byTick));
}

// how long the healer player answers an "rp me" call
const CALL_TICKS = 25;
// a healer this close to the caller is the one they called for, when none follows them
const NEAR_CALLER = 6;

/**
 * Returns the healers teammates called "rp me" for lately that poison still won't kill by the tick: the one following
 * the caller, or else the nearest to them.
 */
export function calledRps(p: PlayerApi, byTick: number): HealerView[] {
  const calls = p.chatMessages.filter(
    ({ text, tick, from }) => text.toLowerCase() === RP_ME && from !== p.me.slot && p.game.tick - tick <= CALL_TICKS,
  );
  const living = p.game.healers.filter((healer) => !healer.dying && outlives(p, healer, byTick));
  return calls.flatMap(({ from }) => {
    const caller = p.game.player(from).position;
    const near = living
      .filter(({ position }) => chebyshev(position, caller) <= NEAR_CALLER)
      .sort((a, b) => chebyshev(a.position, caller) - chebyshev(b.position, caller));
    const healer =
      living.find(({ target }) => target?.kind === "player" && sameTile(target.position, caller)) ?? near[0];
    return healer === undefined ? [] : [healer];
  });
}

/** Returns whether a teammate in the role, other than the player, called "rp me", which chat capitalizes. */
export function rpCalledBy(p: PlayerApi, role: Role): boolean {
  return p.chatMessages.some(
    ({ text, role: from, from: slot }) => text.toLowerCase() === RP_ME && from === role && slot !== p.me.slot,
  );
}

// the ticks the healer player gets to show they're on the way, by closing in on the healer
const ON_THE_WAY_TICKS = 3;
const CLOSING = 2;
// a healer player this close is already there
const THERE = 3;

/**
 * Returns a check, to call each tick an rp healer follows the player, that types "rp me" once the healer player isn't
 * on the way to it already (user).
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

// The pull into the cubby east of the east cannon, (42,31) (user): wait south of the cannon for the healer to close in,
// step onto the ramp so it walks along the ramp's south edge, then stand where it rounds the corner into the cubby
const CUBBY_WAIT = tile(42, 29);
const ON_RAMP = tile(41, 31);
// penance can't reach it, so the player holds the healer there without a spray
const CUBBY_HOLD = tile(42, 33);
// how close the healer comes before the player steps onto the ramp
const CLOSE_ENOUGH = 3;

/**
 * Pulls the healer into the cubby east of the east cannon, calling "rp me" unless the healer player is on the way, then
 * holds it there until it eats, dies, stops following or the time passes. Returns whether the player called.
 */
export function* bringRpHealer(p: PlayerApi, healerId: number, until: number): ScriptSteps<boolean> {
  const healer = () => p.game.healers.find(({ id, dying }) => id === healerId && !dying);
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
    pullIntoCubby(p, held, close),
  );
  return calledRp(p);
}

function calledRp(p: PlayerApi): boolean {
  return p.chatMessages.some(({ text, from }) => text.toLowerCase() === RP_ME && from === p.me.slot);
}

/** When an attacker brings rp healers to the cannon. */
export interface RpLures {
  /** The time from which a healer following the player gets brought. */
  readonly from: number;
  /** The tick poison must kill the healer by, or it needs an rp. */
  readonly byTick: number;
  /** The time the player stops holding one. */
  readonly until: number;
}

/**
 * Runs the attacker's fight, leaving it to bring an rp healer that follows the player to the cannon unless the other
 * attacker did. Without a call, e.g. when the healer player rps it on the way, the player fights on (resumed). Returns
 * whether the player called "rp me", after which the other attacker fights the rest (user).
 */
export function* fightOrBringRps(
  p: PlayerApi,
  { from, byTick, until }: RpLures,
  fight: (resumed: boolean) => ScriptSteps,
): ScriptSteps<boolean> {
  let rp: HealerView | undefined;
  const takesRp = () => p.time >= from && !rpCalledBy(p, "attacker") && (rp = rpHealerOn(p, byTick)) !== undefined;
  let steps = fight(false);
  while (yield* stopWhen(takesRp, steps)) {
    if (yield* bringRpHealer(p, rp!.id, until)) {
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

function* walkWhile(p: PlayerApi, to: Tile, going: () => boolean): ScriptSteps {
  if (!going()) {
    return;
  }
  yield* p.send(p.clicks.walk(to));
  yield* p.waitUntil(() => !going() || sameTile(p.me.position, to), Infinity);
}

/** Runs the steps until the check passes before a tick's commands, and returns whether it stopped them. */
export function* stopWhen<T>(stop: () => boolean, steps: ScriptSteps<T>): ScriptSteps<boolean> {
  let next = steps.next();
  while (next.done !== true) {
    if (stop()) {
      return true;
    }
    next = steps.next(yield next.value);
  }
  return false;
}

// how many tiles of a path the dodge checks
const DODGE_LOOKAHEAD = 10;
// a healer sprays from beside the player, so a path keeps this far off it after its steps toward the player
const SPRAY_REACH = 2;
// how far from the player the dodge looks for a tile to walk around through
const DETOUR_RANGE = 8;

// whether the healer, stepping toward the player each tick, can't come beside them as they run the path
function safeFrom(healer: Tile, path: readonly Tile[]): boolean {
  return path.slice(0, DODGE_LOOKAHEAD).every((at, i) => chebyshev(at, healer) - Math.ceil((i + 1) / 2) >= SPRAY_REACH);
}

// the tile to walk around the healer through, by the shortest safe way to the path's end
function detourAround(p: PlayerApi, healer: Tile, end: Tile): Tile | null {
  let best: { at: Tile; cost: number } | null = null;
  for (let dx = -DETOUR_RANGE; dx <= DETOUR_RANGE; dx += 2) {
    for (let dy = -DETOUR_RANGE; dy <= DETOUR_RANGE; dy += 2) {
      const at = tile(p.me.position.x + dx, p.me.position.y + dy);
      const path = p.game.isWalkable(at) ? p.previewSteps(p.clicks.walk(at)) : [];
      const reaches = path.length > 0 && sameTile(path.at(-1)!, at);
      const cost = path.length + chebyshev(at, end);
      if (reaches && safeFrom(healer, path) && (best === null || cost < best.cost)) {
        best = { at, cost };
      }
    }
  }
  return best?.at ?? null;
}

const moves = (command: Command) => command.type === "walk" || command.type === "interact";

/** The steps' latest walk or interaction, held back while it leads past the healer, and the tile walked around through. */
interface Dodge {
  held: readonly Command[];
  detour: Tile | null;
}

// Returns the commands to send in place of the steps' commands: a walk around the healer while the held commands' path
// leads past it, then the held commands again once it doesn't.
function dodged(p: PlayerApi, dodge: Dodge, sent: readonly Command[], healer: HealerView | undefined): Command[] {
  const others = sent.filter((command) => !moves(command));
  const path = dodge.held.length > 0 ? p.previewSteps(...dodge.held) : [];
  if (healer !== undefined && path.length > 0 && !safeFrom(healer.position, path)) {
    const stale = dodge.detour === null || sameTile(p.me.position, dodge.detour);
    const detour = stale ? detourAround(p, healer.position, path.at(-1)!) : dodge.detour;
    dodge.detour = detour;
    const heading = detour !== null && p.me.destination !== null && sameTile(p.me.destination, detour);
    return detour === null || heading ? others : [...others, p.clicks.walk(detour)];
  }
  if (dodge.detour !== null) {
    dodge.detour = null;
    return [...others, ...dodge.held];
  }
  return [...sent];
}

/**
 * Runs the steps, walking around an rp healer that follows the player so it can't spray them on the way, e.g. a
 * collector's run to the converter and the hopper (user). Calls "rp me" for it unless the healer player is on the way.
 */
export function* dodgeRpHealers<T>(p: PlayerApi, byTick: number, steps: ScriptSteps<T>): ScriptSteps<T> {
  const call = rpCall(p);
  const dodge: Dodge = { held: [], detour: null };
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
