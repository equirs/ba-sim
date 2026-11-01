import type { TrapName } from "../commands";
import { FOODS, isFood, type Food } from "../items";
import { sameTile, type Tile } from "../tile";
import type * as BaSim from "./module/api";
import type { ScriptSteps } from "./module/api";
import type { PlayerView } from "./game-view";
import { PlayerApi } from "./player-api";

export class DefenderApi extends PlayerApi implements BaSim.DefenderApi {
  get badFood(): Food {
    return FOODS.find((food) => food !== this.call)!;
  }

  *dropCall(count: number, perTick = 1): ScriptSteps {
    yield* this.drop(this.call, count, perTick);
  }

  *dropBad(count: number, perTick = 1): ScriptSteps {
    yield* this.drop(this.badFood, count, perTick);
  }

  *dropBadOn(at: Tile): ScriptSteps {
    yield* this.waitUntil(() => sameTile(this.me.position, at) || this.me.destination === null);
    yield* this.dropBad(1);
  }

  *dropCallOnArrival(count: number, thenWalkTo?: () => Tile | null): ScriptSteps {
    yield* this.dropOnArrival(this.call, count, thenWalkTo);
  }

  *stock(): ScriptSteps {
    const before = foodCount(this.me);
    yield* this.operate({ kind: "dispenser" }, () => foodCount(this.me) > before);
  }

  *repair(trap: TrapName = "east"): ScriptSteps {
    yield* this.send(this.clicks.repair(trap));
    yield* this.waitUntil(() => this.me.idle);
  }
}

function foodCount(me: PlayerView): number {
  return me.inventory.filter((item) => item !== null && isFood(item)).length;
}
