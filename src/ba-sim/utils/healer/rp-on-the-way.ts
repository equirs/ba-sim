import type { HealerApi, HealerView, PlayerApi, PoisonFood, ScriptSteps, Tile } from "../../core/api";
import { poisonToFeed } from "../calls/unheard-calls";
import { chebyshev, sameTile, tile } from "../../core/tile";
import { foodsOwed } from "./code-feeding";
import { feedUpTo } from "./healers";
import { needing, type Spam } from "./natural-ends";
import { restockStep } from "./restocking";
import { letLand } from "../movement/landing";
import { stepOffRunnerPaths } from "../movement/moving";
import { distanceTo, livingHealer } from "../penance/last-seen";
import { HEALER_DISPENSER } from "../../tiles";
import { TICK } from "../../core/time";

// how close to the player's route a healer must be to get an rp on the way
const ON_THE_WAY = 3;
const RUN_TILES = 2;

/**
 * Returns the tile to feed a standing healer from on the way. That's the tile beside it that the player reaches
 * soonest, then the one nearest to the destination, e.g. (43,36) for a healer on (42,36) on the way south. Returns null
 * for a moving healer, which a feed click chases.
 */
function feedSide(p: PlayerApi, healer: HealerView, on: Tile): Tile | null {
  if (!sameTile(healer.nextPosition, healer.position)) {
    return null;
  }
  const ticksTo = (side: Tile) => {
    const landing = p.previewLandings(p.clicks.walk(side)).findIndex((at) => sameTile(at, side));
    return sameTile(side, p.me.position) ? 0 : landing === -1 ? Infinity : landing + 1;
  };
  const { x, y } = healer.position;
  const [best] = [tile(x, y + 1), tile(x, y - 1), tile(x + 1, y), tile(x - 1, y)]
    .filter((side) => p.game.isWalkable(side))
    .map((side) => ({ side, ticks: ticksTo(side), left: chebyshev(side, on) }))
    .filter(({ ticks }) => ticks !== Infinity)
    .sort((a, b) => a.ticks - b.ticks || a.left - b.left);
  return best?.side ?? null;
}

/**
 * Where {@link rpOnTheWay} walks, how long it feeds for, which healers it feeds and how far it goes for them.
 *
 * @category Restock routing
 */
export interface OnTheWay {
  readonly to: Tile;
  /** When to stop feeding and return, in seconds. */
  readonly until: number;
  /** Returns whether to feed the healer, e.g. to leave lured ones alone. Feeds any healer by default. */
  readonly only?: (healer: HealerView) => boolean;
  /** Returns how far to go for the healer, 3 tiles by default. */
  readonly reach?: (healer: HealerView) => number;
}

/**
 * Walks to the dispenser like {@link rpOnTheWay}. With `around`, goes a tick at a time along {@link restockStep}'s
 * route, which keeps the player out of sight of the healers by the trap.
 *
 * @category Restock routing
 */
export function* rpToTheDispenser(
  h: HealerApi,
  spam: Spam,
  { around, ...onTheWay }: Omit<OnTheWay, "to"> & { readonly around: boolean },
): ScriptSteps {
  for (;;) {
    const to = around ? restockStep(h) : HEALER_DISPENSER;
    yield* rpOnTheWay(h, spam, { ...onTheWay, to });
    if (sameTile(to, HEALER_DISPENSER) || h.time >= onTheWay.until - TICK / 2) {
      return;
    }
  }
}

// the next healer in reach to feed, with ones on the way before ones farther off
function nextOnTheWay(
  h: HealerApi,
  spam: Spam,
  { only, reach, food }: Required<Pick<OnTheWay, "only" | "reach">> & { readonly food: PoisonFood | null },
): HealerView | undefined {
  if (food === null || h.me.count(food) === 0) {
    return undefined;
  }
  const distance = (healer: HealerView) => chebyshev(healer.position, h.me.position);
  const inReach = needing(h, spam).filter(
    (healer) => only(healer) && !healer.stunned && distance(healer) <= reach(healer),
  );
  return inReach.find((healer) => distance(healer) <= ON_THE_WAY) ?? inReach[0];
}

/**
 * Walks to the tile around runners, feeding one food at a time to healers within 3 tiles that would outlive the goal,
 * e.g. ones lured to the cannon on the way to the dispenser. Returns on the tile or at the time, so the next click,
 * e.g. a take, can queue during the rest of the walk.
 *
 * @category Restock routing
 */
export function* rpOnTheWay(
  h: HealerApi,
  spam: Spam,
  { to, until, only = () => true, reach = () => ON_THE_WAY }: OnTheWay,
): ScriptSteps {
  // an object's tile, e.g. the dispenser, is reached from beside it
  while ((chebyshev(h.me.position, to) > 1 || h.me.destination !== null) && h.time < until) {
    yield* letLand(h);
    // a player who's out of the called food keeps walking
    const food = poisonToFeed(h);
    const near = nextOnTheWay(h, spam, { only, reach, food });
    if (near === undefined) {
      // the run passes runners on their way to the trap, and bumping one ruins its timing (e.g. on x = 45)
      yield* stepOffRunnerPaths(h, to, { plan: true });
    } else {
      const side = feedSide(h, near, to);
      if (side !== null && !sameTile(h.me.position, side) && food !== null) {
        // the feed follows the walk's path until it ends, so it lands from that side as the player arrives
        yield* h.send(h.clicks.walk(side), h.clicks.feed(near.id, food));
        continue;
      }
      const tick = h.game.tick;
      yield* feedUpTo(h, near.id, 1, { deadline: until });
      // a feed that can't start returns at once
      if (h.game.tick === tick) {
        yield* h.wait();
      }
    }
  }
}

/**
 * When the player has to be back at the dispenser, and which foods {@link rpsOnTheWayBack} may give.
 *
 * @category Restock routing
 */
export interface WayBack {
  /** The time the player has to be back by, e.g. just before the call changes. */
  readonly by: number;
  /** Returns whether the healer may take the foods, e.g. not if its death would throw off a reserve's spawn. */
  readonly fits: (healerId: number, foods: number) => boolean;
}

/**
 * Feeds leftover called food to the healers that are short of their foods so far this wave, nearest first, as long as
 * the player can still get back to the dispenser in time. `foods` gives each healer's total by spawn order.
 *
 * @example
 * ```ts
 * // the 18s and 24s have a 2nd food by the end of the second call
 * yield* rpsOnTheWayBack(h, { 3: 2, 4: 2 }, { by: 60.0, fits: () => true });
 * ```
 *
 * @category Restock routing
 */
export function* rpsOnTheWayBack(
  h: HealerApi,
  foods: Readonly<Record<number, number>>,
  { by, fits }: WayBack,
): ScriptSteps {
  const run = (from: Tile, to: Tile) => Math.ceil(Math.max(chebyshev(from, to) - 1, 0) / RUN_TILES) * TICK;
  // the latest click on the healer that gets the player back in time
  const lastClick = (id: number) => by - run(livingHealer(h, id)?.position ?? h.me.position, HEALER_DISPENSER) - TICK;
  const inTime = (id: number) =>
    h.time + run(h.me.position, livingHealer(h, id)?.position ?? h.me.position) <= lastClick(id) + TICK / 2;
  for (;;) {
    const food = poisonToFeed(h);
    const [next] = Object.entries(foods)
      .map(([id, total]) => [Number(id), foodsOwed(h, Number(id), total)] as const)
      .filter(([id, owed]) => owed > 0 && inTime(id) && fits(id, owed))
      .sort(([a], [b]) => distanceTo(h, a) - distanceTo(h, b));
    if (food === null || h.me.count(food) === 0 || next === undefined) {
      return;
    }
    const tick = h.game.tick;
    yield* feedUpTo(h, next[0], 1, { deadline: () => lastClick(next[0]) });
    // a feed that can't start returns at once
    if (h.game.tick === tick) {
      return;
    }
  }
}
