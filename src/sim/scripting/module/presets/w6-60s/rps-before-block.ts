import type { HealerApi, HealerView, ScriptSteps, Tile } from "../../core/api";
import { chebyshev, sameTile, tile } from "../../core/tile";
import { TICK } from "../../core/time";
import { feedUpTo } from "../../utils/healer/healers";
import { outlivesPoison, type PoisonTracker } from "../../utils/penance/poison";

// W6 60s. The healer player's rps between the restock and the block for the 42s.

/** How the healer player gets from the restock to the block, and which rps it feeds on the way. */
export interface BlockRun {
  readonly block: Tile;
  /** The healers to rp, e.g. the 18s and 24s. */
  readonly rps: readonly number[];
  /** An rp that outlives this tick on poison gets a food. */
  readonly deathAfter: number;
  /** How many tiles an rp may add to the run to the block. */
  readonly reach: (id: number) => number;
  /** No rp before then. */
  readonly rpsFrom: number;
  /** The player stands on the block by then, for the 42s's first food. */
  readonly onBlockBy: number;
  /**
   * Where the player waits until `leaveAt`. Without one, the player waits out of the 42s's sight until it spawns, so it
   * never picks the player.
   */
  readonly wait?: { readonly tile: Tile; readonly leaveAt: number };
}

const FORTY_TWO = 5;
// the 42s picks a player it sees on its spawn tick
const FORTY_TWO_SPAWN = 42.0;
// the 42s spawns late after this, at 48.0
const LATE_SPAWN_CHECK = 42.6;
// hidden from the healer spawn, and on the way from the dispenser to the block
const HIDING_TILE = tile(42, 31);

const runTime = (from: Tile, to: Tile) => Math.ceil(chebyshev(from, to) / 2) * TICK;

function fortyTwoChose(h: HealerApi): boolean {
  return h.game.healer(FORTY_TWO) !== undefined || h.time >= LATE_SPAWN_CHECK - TICK / 2;
}

// the last click on the rp that leaves time to run to the block, and to get out of sight before the 42s spawns
function lastClick(h: HealerApi, run: BlockRun, rp: HealerView): number {
  const toBlock = run.onBlockBy - TICK - runTime(rp.position, run.block);
  if (run.wait !== undefined || fortyTwoChose(h) || !h.game.healerSpawnCanSee(rp.position)) {
    return toBlock;
  }
  return Math.min(toBlock, FORTY_TWO_SPAWN - TICK - runTime(rp.position, HIDING_TILE));
}

// the nearest rp that poison won't kill in time, within reach and with time left to feed it
function nextRp(h: HealerApi, tracker: PoisonTracker, run: BlockRun): HealerView | undefined {
  if (h.time < run.rpsFrom - TICK / 2) {
    return undefined;
  }
  // eachTick updates the tracker after the steps, so it lags a tick here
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

function destination(h: HealerApi, run: BlockRun): Tile {
  if (run.wait === undefined) {
    return fortyTwoChose(h) ? run.block : HIDING_TILE;
  }
  return h.time < run.wait.leaveAt - TICK / 2 ? run.wait.tile : run.block;
}

function* feedRp(h: HealerApi, tracker: PoisonTracker, run: BlockRun, rp: HealerView): ScriptSteps {
  // switches to the other rp once it's nearer
  const deadline = () => (nextRp(h, tracker, run)?.id === rp.id ? lastClick(h, run, h.game.healer(rp.id) ?? rp) : 0);
  const before = h.game.tick;
  yield* feedUpTo(h, rp.id, 1, { deadline });
  if (h.game.tick === before) {
    yield* h.wait();
  }
}

/**
 * Rps from the restock, nearest first, and runs to the block once the wait is over. Ends on the block, or on the way
 * there when the block is due. An rp may pull the player back toward the dispenser, since there's leeway in the run to
 * the block.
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
    // without a wait, the rps end once the player sets off for the block
    if (toBlock && run.wait === undefined) {
      yield* h.send(h.clicks.walk(run.block));
      return;
    }
    // hands over with a tick of the walk left, which lets the first food on the 42s land on arrival
    if (toBlock && walkingTo !== null && (h.ticksToArrive() <= 1 || h.time >= run.onBlockBy - TICK / 2)) {
      return;
    }
    if (walkingTo === null || !sameTile(walkingTo, to)) {
      walkingTo = to;
      yield* h.send(h.clicks.walk(to));
    } else {
      yield* h.wait();
    }
  }
}
