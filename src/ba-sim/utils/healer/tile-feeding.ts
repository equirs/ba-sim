import type { HealerApi, ScriptSteps, Tile } from "../../core/api";
import { chebyshev, sameTile, tile } from "../../core/tile";
import { deadlinePassed, deadlineTime, feedUpTo, feedWithOneClick, type Deadline } from "./healers";
import { landAtOrAfter, settleUntil } from "./code-feeding";
import { foodsEaten, livingHealer } from "../penance/last-seen";
import { keepOffDefender } from "../movement/phasing";
import { TICK } from "../../core/time";
import { luredOntoRole } from "../penance/healer-targets";
import { likelyTarget } from "../penance/target-guesses";

// For a healer player who waits on a tile for healers to arrive, rather than moving in.

// how long before the rp lands the player steps off a pinned healer, so that it leaves well ahead of the next spawn
const RELEASE_BEFORE = 2.4;

/**
 * Waits on the tile for the healer to arrive, then feeds it the foods, clicking each tick to follow it if it walks off,
 * e.g. after spraying the player. The first click goes out once its next step is beside the player, so the food lands
 * as it arrives.
 *
 * @category Feeding
 */
export function* feedFromTile(
  h: HealerApi,
  healerId: number,
  foods: number,
  { at, deadline }: { at: Tile; deadline: Deadline },
): ScriptSteps {
  const dead = () => h.game.healersOut >= healerId && livingHealer(h, healerId) === undefined;
  while (!comesBeside(h, healerId) && !dead() && !deadlinePassed(h, deadline)) {
    yield* standOn(h, at);
  }
  if (comesBeside(h, healerId)) {
    yield* feedUpTo(h, healerId, foods, { deadline });
  }
}

/**
 * Feeds a reserve the foods, meeting a fresh spawn on the tile. If it follows the defender past the tile, it gets fed
 * as it comes beside the player, who blocks its way south. If it targets the player or a runner, it gets fed at once.
 * `firstBy` is the latest click for its first food.
 *
 * @category Fresh spawns
 */
export function* meetOnTile(
  h: HealerApi,
  healerId: number,
  foods: number,
  { at, firstBy, deadline }: { at: Tile; firstBy: Deadline; deadline: Deadline },
): ScriptSteps {
  const eaten = foodsEaten(h, healerId);
  const fresh = eaten === 0;
  // a fresh spawn takes a tick to pick its target
  const waits = () => {
    const healer = livingHealer(h, healerId);
    return healer !== undefined && (likelyTarget(h, healer) === null || luredOntoRole(h, healer, "defender"));
  };
  while (fresh && waits() && !comesBeside(h, healerId) && !deadlinePassed(h, firstBy)) {
    yield* standOn(h, at);
  }
  if (fresh && comesBeside(h, healerId)) {
    h.note("met a reserve on its way to the defender");
    yield* feedUpTo(h, healerId, foods, { deadline });
  }
  yield* feedWithOneClick(h, healerId, foods - (foodsEaten(h, healerId) - eaten), { deadline });
}

/**
 * Times the healer's next food to land at or after the time, like {@link settleUntil}. A healer pinned beside the
 * player stays pinned, even on a runner's path, until the player steps away 4 ticks before the time. It then leads the
 * next spawn instead of stacking with it.
 */
export function* rpFromTile(
  h: HealerApi,
  seconds: number,
  { at, healerId }: { readonly at: Tile; readonly healerId: number },
): ScriptSteps {
  const release = () => h.time >= seconds - RELEASE_BEFORE - TICK / 2;
  while (pinned(h, healerId) && !release()) {
    yield* h.wait();
  }
  const away = pinned(h, healerId) ? awayFrom(h, healerId) : null;
  if (away !== null) {
    yield* h.startWalking(away);
    // stepping aside for a runner would leave the healer out of reach of the rp
    while (h.time < seconds - TICK - TICK / 2) {
      yield* h.wait();
    }
  } else if (!release()) {
    yield* settleUntil(h, seconds, { at, healerId });
  } else {
    yield* landAtOrAfter(h, seconds);
  }
}

/**
 * Waits on the tile, then clicks the healer's first food at the time, e.g. so it lands as the healer arrives. If the
 * player can't get there before then, they click at once instead, since arriving on the click's tick would delay it.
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
  yield* feedWithOneClick(h, healerId, 1, { deadline });
}

/**
 * Walks to the tile, if given, to wait for a spawn's first food. Does nothing if the healer is already out, since it
 * should be fed at once instead.
 *
 * @category Fresh spawns
 */
export function* headForSpawn(h: HealerApi, healerId: number, at: Tile | undefined): ScriptSteps {
  if (at !== undefined && h.game.healersOut < healerId) {
    yield* h.send(keepOffDefender(h, h.clicks.walk(at)));
  }
}

// the walkable tile on the opposite side of the player from the healer, or null
function awayFrom(h: HealerApi, healerId: number): Tile | null {
  const healer = livingHealer(h, healerId)!;
  const { x, y } = h.me.position;
  const away = tile(2 * x - healer.position.x, 2 * y - healer.position.y);
  return h.game.isWalkable(away) ? away : null;
}

// whether the player blocks the healer's next step, which leaves it beside the player
function pinned(h: HealerApi, healerId: number): boolean {
  const healer = livingHealer(h, healerId);
  return healer !== undefined && comesBeside(h, healerId) && sameTile(healer.nextPosition, healer.position);
}

function* standOn(h: HealerApi, at: Tile): ScriptSteps {
  yield* sameTile(h.me.position, at) ? h.wait() : h.send(keepOffDefender(h, h.clicks.walk(at)));
}

function comesBeside(h: HealerApi, healerId: number): boolean {
  const healer = livingHealer(h, healerId);
  const { x, y } = h.me.position;
  return healer !== undefined && Math.abs(healer.nextPosition.x - x) + Math.abs(healer.nextPosition.y - y) === 1;
}
