import type { HealerApi, HealerView, PlayerApi, ScriptSteps, Tile } from "../../core/api";
import { poisonToFeed } from "../calls/unheard-calls";
import { chebyshev, sameTile, tile } from "../../core/tile";
import { feedUpTo } from "./healers";
import { needing, type Spam } from "./natural-ends";
import { restockStep } from "./restocking";
import { letLand } from "../movement/landing";
import { stepOffRunnerPaths } from "../movement/moving";
import { HEALER_DISPENSER } from "../../tiles";
import { TICK } from "../../core/time";

// how close to the player's way a healer gets an rp on the way
const ON_THE_WAY = 3;

/**
 * Returns the tile beside a standing healer that the player feeds it from on the way. It picks the one reached soonest,
 * then the one nearest the way on, e.g. (43,36) for a healer on (42,36) on the way south. Null for a moving healer,
 * which a feed click chases.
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
 * Where {@link rpOnTheWay} walks, until when it feeds, which healers and from how far.
 *
 * @category Restock routing
 */
export interface OnTheWay {
  readonly to: Tile;
  readonly until: number;
  readonly only?: (healer: HealerView) => boolean;
  readonly reach?: (healer: HealerView) => number;
}

/**
 * Walks to the dispenser as {@link rpOnTheWay} does, a tick at a time on {@link restockStep}'s way when `around`, which
 * keeps the player out of the trap's healers' sight.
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

/**
 * Walks to the tile around runners, feeding a food at a time to the healers within 3 tiles that would outlive the goal,
 * e.g. those lured to the cannon on the way to the dispenser. It returns on the tile or at the time, so the next click
 * (e.g. a take) can queue during the rest of the walk. `only` limits which healers, e.g. to leave lured ones alone, and
 * `reach` sets how far the player goes for one, e.g. further for a narnia.
 *
 * @category Restock routing
 */
export function* rpOnTheWay(
  h: HealerApi,
  spam: Spam,
  { to, until, only = () => true, reach = () => ON_THE_WAY }: OnTheWay,
): ScriptSteps {
  // an object's tile, e.g. the dispenser, is reached beside it
  while ((chebyshev(h.me.position, to) > 1 || h.me.destination !== null) && h.time < until) {
    yield* letLand(h);
    // a player out of the call's food walks on
    const food = poisonToFeed(h);
    const fed = food !== null && h.me.count(food) > 0;
    const [near] = needing(h, spam).filter(
      (healer) => fed && only(healer) && !healer.stunned && chebyshev(healer.position, h.me.position) <= reach(healer),
    );
    if (near === undefined) {
      // the run passes runners on their way to the trap, and a bumped one loses its timing (e.g. on x=45)
      yield* stepOffRunnerPaths(h, to, { plan: true });
    } else {
      const side = feedSide(h, near, to);
      if (side !== null && !sameTile(h.me.position, side) && food !== null) {
        // the feed keeps the walk's path until it runs out, so it lands from that side as the player arrives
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
