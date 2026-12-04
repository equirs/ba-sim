import type { TrapName } from "../commands/commands";
import { FOODS, isFood, type Food, type PoisonFood } from "../items/items";
import type * as BaSim from "./module/core/api";
import type { ScriptSteps } from "./module/core/api";
import type { PlayerView } from "./player-view";
import { PlayerApi } from "./player-api";

export class DefenderApi extends PlayerApi<Food, PoisonFood> implements BaSim.DefenderApi {
  get badFood(): Food {
    const heard = this.heard;
    if (heard === null) {
      throw new Error("There is no bad food before a call is heard; wait with hearCall()");
    }
    return FOODS.find((food) => food !== heard)!;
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
