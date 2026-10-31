import type { TrapName } from "../commands";
import { FOODS, isFood, type Food } from "../items";
import { sameTile, type Tile } from "../tile";
import type { PlayerView } from "./game-view";
import { PlayerApi } from "./player-api";
import type { ScriptSteps } from "./script";

/** What a defender script can see and do: the shared player API, plus food and trap actions. */
export class DefenderApi extends PlayerApi {
  /** Returns the food the script drops as bad food, which doesn't match the call. */
  get badFood(): Food {
    return FOODS.find((food) => food !== this.call)!;
  }

  /** Drops food matching the call, a few per tick, and waits for the last to land. */
  *dropCall(count: number, perTick = 1): ScriptSteps {
    yield* this.drop(this.call, count, perTick);
  }

  /** Drops food that doesn't match the call, e.g. for a trail nothing should eat. */
  *dropBad(count: number, perTick = 1): ScriptSteps {
    yield* this.drop(this.badFood, count, perTick);
  }

  /**
   * Drops one bad food on the tile once the player stands on it, e.g. a trail dropped while running past. A drop lands
   * on the true tile the player clicked from, so this waits for the path to stop there, or to end.
   */
  *dropBadOn(at: Tile): ScriptSteps {
    yield* this.waitUntil(() => sameTile(this.me.position, at) || this.me.destination === null);
    yield* this.dropBad(1);
  }

  /** Drops food matching the call on the destination once the player arrives, all at once. */
  *dropCallOnArrival(count: number, thenWalkTo?: () => Tile | null): ScriptSteps {
    yield* this.dropOnArrival(this.call, count, thenWalkTo);
  }

  /** Stocks up and waits until the food is in the inventory. */
  *stock(): ScriptSteps {
    const before = foodCount(this.me);
    yield* this.operate({ kind: "dispenser" }, () => foodCount(this.me) > before);
  }

  /** Repairs the trap and waits until the repair finishes. */
  *repair(trap: TrapName = "east"): ScriptSteps {
    yield* this.send(this.clicks.repair(trap));
    yield* this.waitUntil(() => this.me.idle);
  }
}

function foodCount(me: PlayerView): number {
  return me.inventory.filter((item) => item !== null && isFood(item)).length;
}
