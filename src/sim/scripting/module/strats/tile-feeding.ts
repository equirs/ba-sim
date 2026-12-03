import type { HealerApi, HealerView, ScriptSteps, Tile } from "../core/api";
import { chebyshev, sameTile, tile } from "../core/tile";
import { feedUpTo, feedWithOneClick, type Deadline } from "./healers";
import { deadlinePassed, deadlineTime, landAtOrAfter, settleUntil } from "./blue-feeding";
import { foodsEaten } from "./last-seen";
import { keepOffDefender } from "./phasing";
import { healersOut } from "./wave-end";

// A healer player waiting on a tile for healers to come up, rather than moving in.

const TICK = 0.6;
// how long before the rp lands the player steps off a pinned healer, so it leaves well ahead of the next spawn (user)
const RELEASE_BEFORE = 2.4;

/**
 * Waits on the tile for the healer to come up rather than moving in (user), then feeds it the foods, clicking each tick
 * to follow it when it walks off, e.g. after spraying the player. The first click goes once its next step is beside the
 * player, so the food lands as it arrives.
 */
export function* feedFromTile(
  h: HealerApi,
  healerId: number,
  { foods, at, deadline }: { foods: number; at: Tile; deadline: Deadline },
): ScriptSteps {
  const dead = () => healersOut(h) >= healerId && living(h, healerId) === undefined;
  while (!comesBeside(h, healerId) && !dead() && !deadlinePassed(h, deadline)) {
    yield* standOn(h, at);
  }
  if (comesBeside(h, healerId)) {
    yield* feedUpTo(h, healerId, foods, deadline);
  }
}

/**
 * Feeds a reserve the foods, meeting a fresh spawn on the tile (user). One following the defender past the tile gets
 * fed as it comes beside, since the player blocks its steps north. One that comes for the player, or goes for a runner,
 * gets fed at once. `firstBy` is the last click for its first food.
 */
export function* meetOnTile(
  h: HealerApi,
  healerId: number,
  { foods, at, firstBy, deadline }: { foods: number; at: Tile; firstBy: Deadline; deadline: Deadline },
): ScriptSteps {
  const eaten = foodsEaten(h, healerId);
  const fresh = eaten === 0;
  // a fresh spawn takes a tick to pick its target
  const waits = () => {
    const healer = living(h, healerId);
    return healer !== undefined && (healer.target === null || followsDefender(h, healer));
  };
  while (fresh && waits() && !comesBeside(h, healerId) && !deadlinePassed(h, firstBy)) {
    yield* standOn(h, at);
  }
  if (fresh && comesBeside(h, healerId)) {
    h.note("met a reserve on its way to the defender");
    yield* feedUpTo(h, healerId, foods, deadline);
  }
  yield* feedWithOneClick(h, healerId, foods - (foodsEaten(h, healerId) - eaten), deadline);
}

/**
 * Paces the healer's next food to land at or after the time, like {@link settleUntil}. A healer pinned beside the player
 * stays pinned, even on a runner's path, until the player steps away from it 4 ticks before the time (user). Released
 * then, it leads the next spawn instead of stacking with it.
 */
export function* rpFromTile(h: HealerApi, [at, healerId]: readonly [Tile, number], seconds: number): ScriptSteps {
  const release = () => h.time >= seconds - RELEASE_BEFORE - TICK / 2;
  while (pinned(h, healerId) && !release()) {
    yield* h.wait();
  }
  const away = pinned(h, healerId) ? awayFrom(h, healerId) : null;
  if (away !== null) {
    yield* h.send(h.clicks.walk(away));
    // a step aside for a runner would leave the healer out of reach of the rp
    while (h.time < seconds - TICK - TICK / 2) {
      yield* h.wait();
    }
  } else if (!release()) {
    yield* settleUntil(h, [at, healerId], seconds);
  } else {
    yield* landAtOrAfter(h, seconds);
  }
}

/**
 * Waits on the tile, then clicks the healer's first food at the time, e.g. so it lands as the healer comes up (user).
 * Arriving on the click's tick would delay the click, so without time to get there first the player clicks at once.
 */
export function* tagFromTile(
  h: HealerApi,
  healerId: number,
  { at, clickAt, deadline }: { at: Tile; clickAt: Deadline; deadline: Deadline },
): ScriptSteps {
  const arrival = () => h.time + Math.ceil(chebyshev(h.me.position, at) / 2) * TICK;
  const inTime = () => sameTile(h.me.position, at) || arrival() <= deadlineTime(clickAt) - TICK + TICK / 2;
  while (inTime() && !deadlinePassed(h, clickAt)) {
    yield* standOn(h, at);
  }
  yield* feedWithOneClick(h, healerId, 1, deadline);
}

// the walkable tile on the player's far side from the healer, or null
function awayFrom(h: HealerApi, healerId: number): Tile | null {
  const healer = living(h, healerId)!;
  const { x, y } = h.me.position;
  const away = tile(2 * x - healer.position.x, 2 * y - healer.position.y);
  return h.game.isWalkable(away) ? away : null;
}

// whether the player blocks the healer's next step, which leaves it beside the player
function pinned(h: HealerApi, healerId: number): boolean {
  const healer = living(h, healerId);
  return healer !== undefined && comesBeside(h, healerId) && sameTile(healer.nextPosition, healer.position);
}

function* standOn(h: HealerApi, at: Tile): ScriptSteps {
  yield* sameTile(h.me.position, at) ? h.wait() : h.send(keepOffDefender(h, h.clicks.walk(at)));
}

function followsDefender(h: HealerApi, { target }: HealerView): boolean {
  const [defender] = h.game.players("defender");
  return target?.kind === "player" && defender !== undefined && sameTile(target.position, defender.position);
}

function comesBeside(h: HealerApi, healerId: number): boolean {
  const healer = living(h, healerId);
  const { x, y } = h.me.position;
  return healer !== undefined && Math.abs(healer.nextPosition.x - x) + Math.abs(healer.nextPosition.y - y) === 1;
}

function living(h: HealerApi, healerId: number): HealerView | undefined {
  return h.game.healers.find(({ id, dying }) => id === healerId && !dying);
}
