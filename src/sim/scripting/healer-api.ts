import type { Food, HealerStock, PoisonFood } from "../items/items";
import type * as BaSim from "./module/core/api";
import type { ScriptSteps } from "./module/core/api";
import { PlayerApi } from "./player-api";

export class HealerApi extends PlayerApi<PoisonFood, Food> implements BaSim.HealerApi {
  *stockPoison(): ScriptSteps {
    const before = this.me.inventory.filter((item) => item !== null).length;
    yield* this.operate(
      { kind: "healer-dispenser" },
      () => this.me.inventory.filter((item) => item !== null).length > before,
    );
  }

  *takePoison(item: HealerStock): ScriptSteps {
    const before = this.me.count(item);
    yield* this.operate({ kind: "healer-dispenser", take: item }, () => this.me.count(item) > before);
  }

  *feed(healer: number, food?: PoisonFood): ScriptSteps {
    const fed = food ?? (yield* this.hearCall());
    const before = this.me.count(fed);
    yield* this.operate({ kind: "healer", id: healer, food: fed }, () => this.me.count(fed) < before);
  }

  *alchHorn(spell: "low" | "high" = "low"): ScriptSteps {
    const slot = this.me.inventory.indexOf("healer-horn");
    if (slot !== -1) {
      yield* this.send({ type: "alch", spell, slot });
    }
  }
}
