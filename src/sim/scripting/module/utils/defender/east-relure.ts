import type { DefenderApi, HealerView, PlayerApi, ScriptSteps, Tile } from "../../core/api";
import { chebyshev, tile } from "../../core/tile";
import { deathTick, poisonEstimate } from "../penance/poison";
import { TICK } from "../../core/time";

/**
 * The wave's last healer, which mustn't see the defender at its spawn.
 *
 * @category Luring healers
 */
export interface LastHealer {
  /** Its spawn order. */
  readonly lastHealer: number;
  /** The most healers out at once in the wave. */
  readonly healersAtOnce: number;
}

/**
 * How a defender relures the healers the reds need onto the east cannon's side, then gets out of the last spawn's
 * sight.
 *
 * @category Luring healers
 */
export interface EastRelure extends LastHealer {
  /** The healers to bring around the cannon from the south, read when the pull south starts. */
  readonly important: () => readonly number[];
  /** The time the pull south starts, or earlier for a last healer due. */
  readonly pullFrom: number;
  /** The tile the pull south walks to, (46,30) by default. */
  readonly pullTo?: Tile;
  /** Whether the pull must go on, e.g. while a healer would still round the cannon's north side. Never by default. */
  readonly holdWhile?: () => boolean;
  /** The latest time the pull ends, 57.6 by default (on the launcher by a last healer's spawn on 60.0). */
  readonly leaveBy?: number;
}

// South of the trap and east of the cannon, out of the healer spawn's sight. Healers following the defender here come
// down east of the trap, so they follow it onto the cannon's east side (43,33) or into the cubby (42,31), not north of
// it.
const PULL_SOUTH = tile(46, 30);
// followers this far south come around the cannon from the south
const SOUTH_ENOUGH = 33;
// Out of the healer spawn's sight all the way to the launcher, which the launcher's own path from the east isn't. The
// run south from the relure wait (47,34) takes 3 ticks.
const HIDDEN_ROUTE = [tile(47, 28), tile(41, 28)];
const TICKS_TO_HIDE = 3;
// a healer this close can reach the defender and spray it before a step lands, which loses it
const SPRAY_REACH = 3;
// still on the launcher by a last healer's spawn on 60.0, out of its sight
const LEAVE_BY = 57.6;

/**
 * Waits where the defender stands, e.g. east of the trap on (47,34), then pulls the important healers following it
 * south until they come around the cannon from the south. Returns before one sprays the defender, which loses it, or
 * once the last healer is out or time runs short, so the last healer never sees the defender. The defender heads for
 * the launcher next.
 *
 * @category Luring healers
 */
export function* relureEastOfCannon(d: DefenderApi, plan: EastRelure): ScriptSteps {
  const lastOut = () => d.game.healersOut >= plan.lastHealer;
  const lastDue = () => lastHealerDue(d, plan);
  yield* d.waitUntil(() => d.time >= plan.pullFrom - TICK / 2 || lastOut() || lastDue(), Infinity);
  if (lastOut() || lastDue()) {
    yield* hideFromLastHealer(d);
    return;
  }
  const important = plan.important();
  const { pullTo = PULL_SOUTH, leaveBy = LEAVE_BY, holdWhile = () => false } = plan;
  yield* d.send(d.clicks.walk(pullTo));
  yield* d.waitUntil(() => {
    const following = d.game.healers.filter(
      (healer) => important.includes(healer.id) && !healer.dying && follows(d, healer),
    );
    const ready = following.every(({ position }) => position.y <= SOUTH_ENOUGH);
    const close = following.some(({ position }) => chebyshev(position, d.me.position) <= SPRAY_REACH);
    // the launcher's path from further north goes around the north of the cannon
    const south = d.me.position.y <= pullTo.y + 1;
    return (south && (ready || close) && !holdWhile()) || lastOut() || d.time >= leaveBy - TICK / 2;
  }, Infinity);
}

/** Walks around the south toward the launcher, out of an early last healer's sight. */
export function* hideFromLastHealer(d: DefenderApi): ScriptSteps {
  d.note("hid from an early last healer");
  for (const at of HIDDEN_ROUTE) {
    yield* d.walkTo(at);
  }
}

/** Returns whether the last healer spawns on the next spawn check, which the defender must be out of its sight for. */
export function lastHealerDue(d: DefenderApi, { lastHealer, healersAtOnce }: LastHealer): boolean {
  const check = d.game.nextSpawnCheck;
  // a healer dying on the check's tick dies before it
  const dead = d.game.healers.filter(
    (healer) => !healer.dying && deathTick(poisonEstimate(healer), d.game.tick) <= check,
  ).length;
  const living = d.game.healersOut - d.game.healersKilled - dead;
  return d.game.healersOut === lastHealer - 1 && living < healersAtOnce && check - d.game.tick <= TICKS_TO_HIDE;
}

/** Returns whether the healer targets the player, as its facing shows. */
export function follows(p: PlayerApi, { target }: HealerView): boolean {
  return target?.kind === "player" && chebyshev(target.position, p.me.position) <= 1;
}
