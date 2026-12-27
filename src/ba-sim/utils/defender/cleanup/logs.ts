import type { DefenderApi, Food, ScriptSteps, Tile } from "../../../core/api";
import { chebyshev, sameTile, tile } from "../../../core/tile";
import { FOODS } from "../../../mechanics";

// the longest a run to the logs takes
const LOGS_TICKS = 30;
// the render distance, which ground items show within
const VIEW = 15;

/**
 * Takes logs from the tile, or from the log spawn next to it if only that one has logs. Waits for them, since another
 * click on that tick would cancel the pickup. With a full inventory, drops a spare food there first.
 *
 * @category Leftover runners
 */
export function* grabLogs(d: DefenderApi, at: Tile): ScriptSteps {
  let from: Tile | null = null;
  for (let ticks = 0; ticks < LOGS_TICKS && d.me.count("logs") === 0; ticks++) {
    const aim = logsAim(d, at, from);
    if (from === null || !sameTile(aim, from)) {
      from = aim;
      yield* d.send(d.clicks.take(aim, "logs"));
    } else if (!d.me.idle) {
      yield* d.wait();
    } else if (d.me.inventory.every((item) => item !== null) && sameTile(d.me.position, from)) {
      yield* d.send(...d.clicks.drop(spareFood(d)));
      from = null;
    } else {
      return;
    }
  }
}

// the logs' tile the defender stands on, since they're landing, else the logs in view nearest the tile
function logsAim(d: DefenderApi, at: Tile, from: Tile | null): Tile {
  return from !== null && sameTile(d.me.position, from) ? from : (logsNear(d, at) ?? from ?? at);
}

// the food the defender holds most of, other than the call if it holds any other
function spareFood(d: DefenderApi): Food {
  const held = FOODS.filter((food) => d.me.count(food) > 0);
  const others = held.filter((food) => food !== d.heard);
  return (others.length > 0 ? others : held).sort((a, b) => d.me.count(b) - d.me.count(a))[0] ?? FOODS[0]!;
}

// the tile with logs in view, the given one first, else one next to it, where the other log spawn is
function logsNear(d: DefenderApi, at: Tile): Tile | undefined {
  if (chebyshev(d.me.position, at) > VIEW) {
    return undefined;
  }
  const near = [at];
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      near.push(tile(at.x + dx, at.y + dy));
    }
  }
  return near.find((each) => d.game.groundAt(each).some(({ kind }) => kind === "logs"));
}
