import type { DefenderApi, HealerView, PlayerApi, ScriptSteps, Tile } from "../../core/api";
import { chebyshev, tile } from "../../core/tile";
import { deathTick, poisonEstimate } from "../penance/poison";
import { lastHealerOut } from "../penance/spawn-timing";
import { TICK } from "../../core/time";
import { luredTo } from "../penance/healer-targets";

/**
 * How a defender relures the healers that reds are needed for onto the east side of the cannon, then gets out of the
 * last spawn's sight.
 *
 * @category Luring healers
 */
export interface EastRelure {
  /** The healers to bring around the south of the cannon, read when the defender starts pulling them south. */
  readonly important: () => readonly number[];
  /** When the defender starts pulling them south. If the last healer is due before then, the defender hides instead. */
  readonly pullFrom: number;
  /** The tile the defender pulls them toward, (46,30) by default. */
  readonly pullTo?: Tile;
  /**
   * Returns whether to keep pulling, e.g. while a healer would still go around the north side of the cannon. Never by
   * default.
   */
  readonly holdWhile?: () => boolean;
  /**
   * The latest time to stop pulling, 57.6 by default, which reaches the launcher before a last healer spawns at 60.0.
   */
  readonly leaveBy?: number;
}

// South of the trap and east of the cannon, out of the healer spawn's sight. Healers following the defender here walk
// south, east of the trap. They then follow it to the cannon's east side (43,33) or into the cubby (42,31), rather than
// around the north.
const PULL_SOUTH = tile(46, 30);
// followers this far south go around the south of the cannon
const SOUTH_ENOUGH = 33;
// This stays out of the healer spawn's sight all the way to the launcher, unlike the launcher's own path from the east.
// The run south from the relure wait (47,34) takes 3 ticks.
const HIDDEN_ROUTE = [tile(47, 28), tile(41, 28)];
const TICKS_TO_HIDE = 3;
// a healer this close can spray the defender before a step lands, which loses the lure
const SPRAY_REACH = 3;
// gets to the launcher, out of sight, before a last healer spawns at 60.0
const LEAVE_BY = 57.6;

/**
 * Waits where the defender stands, e.g. east of the trap on (47,34), then pulls the important healers following it
 * south until they'd go around the south of the cannon. Returns before one sprays the defender, which would lose its
 * lure. Also returns once the last healer is out or time runs short, so that healer never sees the defender. The
 * defender should head for the launcher next.
 *
 * @category Luring healers
 */
export function* relureEastOfCannon(d: DefenderApi, plan: EastRelure): ScriptSteps {
  const lastOut = () => lastHealerOut(d);
  const lastDue = () => lastHealerDue(d);
  yield* d.waitUntil(() => d.time >= plan.pullFrom - TICK / 2 || lastOut() || lastDue(), Infinity);
  if (lastOut() || lastDue()) {
    yield* hideFromLastHealer(d);
    return;
  }
  const important = plan.important();
  const { pullTo = PULL_SOUTH, leaveBy = LEAVE_BY, holdWhile = () => false } = plan;
  yield* d.startWalking(pullTo);
  yield* d.waitUntil(() => {
    const following = d.game.healers.filter(
      (healer) => important.includes(healer.id) && !healer.dying && follows(d, healer),
    );
    const ready = following.every(({ position }) => position.y <= SOUTH_ENOUGH);
    const close = following.some(({ position }) => chebyshev(position, d.me.position) <= SPRAY_REACH);
    // from farther north, the launcher's path goes around the north of the cannon
    const south = d.me.position.y <= pullTo.y + 1;
    return (south && (ready || close) && !holdWhile()) || lastOut() || d.time >= leaveBy - TICK / 2;
  }, Infinity);
}

/** Walks around the south toward the launcher, out of sight of a last healer that's early. */
export function* hideFromLastHealer(d: DefenderApi): ScriptSteps {
  d.note("hid from an early last healer");
  for (const at of HIDDEN_ROUTE) {
    yield* d.walkTo(at);
  }
}

/** Returns whether the last healer spawns on the next spawn check, which the defender has to be out of sight for. */
export function lastHealerDue(d: DefenderApi): boolean {
  const { healersOut, healersTotal, healersAtOnce } = d.game;
  const check = d.game.nextSpawnCheckTick;
  // a healer dying on the check's tick dies before it
  const dead = d.game.healers.filter(
    (healer) => !healer.dying && deathTick(poisonEstimate(healer), d.game.tick) <= check,
  ).length;
  const living = healersOut - d.game.healersKilled - dead;
  return healersOut === healersTotal - 1 && living < healersAtOnce && check - d.game.tick <= TICKS_TO_HIDE;
}

/** Returns whether the healer seems to target the player, or someone beside them. */
export function follows(p: PlayerApi, healer: HealerView): boolean {
  const on = luredTo(p, healer);
  return on !== null && chebyshev(on, p.me.position) <= 1;
}
