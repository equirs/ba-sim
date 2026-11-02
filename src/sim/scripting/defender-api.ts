import type { TrapName } from "../commands";
import { FOODS, isFood, type Food } from "../items";
import type * as BaSim from "./module/core/api";
import type { ScriptSteps } from "./module/core/api";
import type { PlayerView } from "./game-view";
import { PlayerApi } from "./player-api";

export class DefenderApi extends PlayerApi implements BaSim.DefenderApi {
  get badFood(): Food {
    return FOODS.find((food) => food !== this.call)!;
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
