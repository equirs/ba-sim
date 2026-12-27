import type { HealerApi, HealerView, ScriptSteps, Tile } from "../../core/api";
import { chebyshev, sameTile, tile } from "../../core/tile";
import { SPAWN_MEET } from "../../tiles";
import { BETWEEN_SPAWNS } from "../../tiles/w10";
import { blocksRunnerOnArrival, stepAsideFromRunners } from "../movement/moving";
import { keepOffDefender, onDefendersTile } from "../movement/phasing";
import { livingHealer } from "../penance/last-seen";

// a healer this close gets its food within a tick or two of the click
const NEAR = 2;
// how far from the spawn cave the player can still catch a fresh healer in its window
const NEAR_CAVE = 4;
// following a healer farther than this pulls the player away from the rest
const FOLLOW_RANGE = 15;

/**
 * Waits until `done`, moving to where the next food goes: near the healer, or near the spawn cave if it hasn't spawned.
 * With neither, the player settles in the east, which keeps healers from spreading west, or between the spawns on wave
 * 10. Stays out of runners' way.
 *
 * @category Feeding
 */
export function* standBy(h: HealerApi, healerId: number | (() => number), done: () => boolean): ScriptSteps {
  while (!done()) {
    const id = typeof healerId === "number" ? healerId : healerId();
    const aside = h.me.idle && !onDefendersTile(h) ? stepAsideFromRunners(h) : null;
    const to = aside === null ? standByTile(h, id) : null;
    const walk = to === null ? null : keepOffDefender(h, h.clicks.walk(to));
    if (aside !== null) {
      yield* h.send(aside);
    } else if (walk !== null && !blocksRunnerOnArrival(h, [walk])) {
      yield* h.send(walk);
    } else {
      yield* h.wait();
    }
  }
}

// where to walk to be ready for the healer's next food, or null to stay
function standByTile(h: HealerApi, healerId: number): Tile | null {
  const healer = livingHealer(h, healerId);
  if (healer !== undefined && chebyshev(healer.position, h.me.position) <= FOLLOW_RANGE) {
    return nearTile(h, healer);
  }
  if (healerId > h.game.healersOut) {
    // a walk in progress may lead to a better tile
    return chebyshev(h.me.position, h.game.healerSpawn) <= NEAR_CAVE ? null : settleTile(h);
  }
  const settle = settleTile(h);
  return sameTile(h.me.position, settle) ? null : settle;
}

// where the player waits with no healer to feed
function settleTile(h: HealerApi): Tile {
  return h.game.wave === 10 ? BETWEEN_SPAWNS : SPAWN_MEET;
}

// the closest tile near the healer's next one, preferring ones closer to the settle tile, or null if already near
function nearTile(h: HealerApi, { nextPosition: { x, y } }: HealerView): Tile | null {
  if (chebyshev(h.me.position, tile(x, y)) <= NEAR) {
    return stop(h);
  }
  const span = Array.from({ length: 2 * NEAR + 1 }, (_, i) => i - NEAR);
  const tiles = span.flatMap((dx) => span.map((dy) => tile(x + dx, y + dy))).filter((at) => h.game.isWalkable(at));
  const distance = (at: Tile) => chebyshev(at, h.me.position);
  const settle = settleTile(h);
  return tiles.sort((a, b) => distance(a) - distance(b) || chebyshev(a, settle) - chebyshev(b, settle))[0] ?? null;
}

// the player's own tile while they walk, which ends the walk
function stop(h: HealerApi): Tile | null {
  const { destination, position } = h.me;
  return destination === null || sameTile(destination, position) ? null : position;
}
