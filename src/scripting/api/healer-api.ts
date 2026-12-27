import type { Food, HealerStock, PoisonFood } from "../../sim/items/items";
import type * as BaSim from "../../ba-sim/core/api";
import type { ScriptSteps } from "../../ba-sim/core/api";
import type { Command } from "../../sim/commands/commands";
import type { Game } from "../../sim/game";
import { Clicks } from "./clicks";
import type { TeamMember } from "../views/game-view";
import { PlayerApi } from "./player-api";
import type { SeatsShared } from "../run/team-plans";

export class HealerApi extends PlayerApi<PoisonFood, Food> implements BaSim.HealerApi {
  override readonly clicks: HealerClicks;

  constructor(game: Game, me: TeamMember, team: readonly TeamMember[], shared: SeatsShared | null = null) {
    super(game, me, team, shared);
    this.clicks = new HealerClicks(me.player);
  }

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

export class HealerClicks extends Clicks implements BaSim.HealerClicks {
  stockPoison(): Command {
    return { type: "interact", target: { kind: "healer-dispenser" } };
  }

  takePoison(item: HealerStock): Command {
    return { type: "interact", target: { kind: "healer-dispenser", take: item } };
  }

  feed(healer: number, food: PoisonFood): Command {
    return { type: "interact", target: { kind: "healer", id: healer, food } };
  }
}
