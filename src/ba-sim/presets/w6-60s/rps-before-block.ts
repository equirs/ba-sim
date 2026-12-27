import type { HealerApi, HealerView, ScriptSteps, Tile } from "../../core/api";
import { chebyshev, sameTile } from "../../core/tile";
import { TICK } from "../../core/time";
import { feedUpTo } from "../../utils/healer/healers";
import { outlivesPoison, type PoisonTracker } from "../../utils/penance/poison";
import { CANNON_CUBBY } from "../../tiles";

// W6 60s: rps between the restock and blocking the 42s.

/** How to get from the restock to the block, and who to rp on the way. */
export interface BlockRun {
  readonly block: Tile;
  /** Who to rp, e.g. the 18s and 24s. */
  readonly rps: readonly number[];
  /** Rp them if poison won't kill them by this tick. */
  readonly deathAfter: number;
  /** How many extra tiles you can run for an rp. */
  readonly reach: (id: number) => number;
  /** Don't rp before this. */
  readonly rpsFrom: number;
  /** Be on the block by now for the 42s's first food. */
  readonly onBlockBy: number;
  /** Where to wait until `leaveAt`. Without this, wait out of the 42s's los until it spawns so it can't lure on you. */
  readonly wait?: { readonly tile: Tile; readonly leaveAt: number };
}

/**
 * Rp from the restock, nearest first, then run to the block. There's some leeway, so an rp can bring you back toward
 * the dispenser.
 * Returns on the block, or on the way there if it's time to block.
 */
export function* rpThenBlock(h: HealerApi, tracker: PoisonTracker, run: BlockRun): ScriptSteps {
  let walkingTo: Tile | null = null;
  for (;;) {
    const rp = nextRp(h, tracker, run);
    if (rp !== undefined) {
      yield* feedRp(h, tracker, run, rp);
      walkingTo = null;
      continue;
    }
    const to = destination(h, run);
    const toBlock = sameTile(to, run.block);
    // no wait tile, so no more rps once you're headed for the block
    if (toBlock && run.wait === undefined) {
      yield* h.startWalking(run.block);
      return;
    }
    // stop with 1 tick left to walk, so the first food on the 42s lands as you arrive
    if (toBlock && walkingTo !== null && (h.ticksToArrive() <= 1 || h.time >= run.onBlockBy - TICK / 2)) {
      return;
    }
    if (walkingTo === null || !sameTile(walkingTo, to)) {
      walkingTo = to;
      yield* h.startWalking(to);
    } else {
      yield* h.wait();
    }
  }
}

// nearest rp that won't die in time, in reach, with enough time to feed it
function nextRp(h: HealerApi, tracker: PoisonTracker, run: BlockRun): HealerView | undefined {
  if (h.time < run.rpsFrom - TICK / 2) {
    return undefined;
  }
  // eachTick updates the tracker after this runs, so it'd be a tick behind
  tracker.update(h.game.tick, h.game.healers);
  const me = h.me.position;
  const direct = chebyshev(me, run.block);
  const rps = h.game.healers.filter(
    (healer) =>
      run.rps.includes(healer.id) &&
      outlivesPoison(healer, h.game.tick, run.deathAfter, tracker.estimate(healer)) &&
      chebyshev(me, healer.position) + chebyshev(healer.position, run.block) - direct <= run.reach(healer.id) &&
      h.time < lastClick(h, run, healer) - TICK / 2,
  );
  return rps.sort((a, b) => chebyshev(me, a.position) - chebyshev(me, b.position))[0];
}

// 42s picks someone it can see as it spawns
const FORTY_TWO_SPAWN = 42.0;
const runTime = (from: Tile, to: Tile) => Math.ceil(chebyshev(from, to) / 2) * TICK;

// last click on this rp that leaves time to run to the block, or to get out of the 42s's los
function lastClick(h: HealerApi, run: BlockRun, rp: HealerView): number {
  const toBlock = run.onBlockBy - TICK - runTime(rp.position, run.block);
  if (run.wait !== undefined || fortyTwoChose(h) || !h.game.healerSpawnCanSee(rp.position)) {
    return toBlock;
  }
  return Math.min(toBlock, FORTY_TWO_SPAWN - TICK - runTime(rp.position, CANNON_CUBBY));
}

const FORTY_TWO = 5;
// if the 42s isn't out by now, it's late and comes at 48.0
const LATE_SPAWN_CHECK = 42.6;

function fortyTwoChose(h: HealerApi): boolean {
  return h.game.healer(FORTY_TWO) !== undefined || h.time >= LATE_SPAWN_CHECK - TICK / 2;
}

function* feedRp(h: HealerApi, tracker: PoisonTracker, run: BlockRun, rp: HealerView): ScriptSteps {
  // switch to the other rp if it's closer
  const deadline = () => (nextRp(h, tracker, run)?.id === rp.id ? lastClick(h, run, h.game.healer(rp.id) ?? rp) : 0);
  const before = h.game.tick;
  yield* feedUpTo(h, rp.id, 1, { deadline });
  if (h.game.tick === before) {
    yield* h.wait();
  }
}

function destination(h: HealerApi, run: BlockRun): Tile {
  if (run.wait === undefined) {
    return fortyTwoChose(h) ? run.block : CANNON_CUBBY;
  }
  return h.time < run.wait.leaveAt - TICK / 2 ? run.wait.tile : run.block;
}
