import type { TrapName } from "../../sim/commands/commands";
import { FOODS, isFood, type Food, type PoisonFood } from "../../sim/items/items";
import type * as BaSim from "../../ba-sim/core/api";
import type { ScriptSteps } from "../../ba-sim/core/api";
import type { PlayerView } from "../views/player-view";
import type { Command } from "../../sim/commands/commands";
import type { Game } from "../../sim/game";
import { Clicks } from "./clicks";
import type { TeamMember } from "../views/game-view";
import { PlayerApi } from "./player-api";
import type { SeatsShared } from "../run/team-plans";

export class DefenderApi extends PlayerApi<Food, PoisonFood> implements BaSim.DefenderApi {
  override readonly clicks: DefenderClicks;

  constructor(game: Game, me: TeamMember, team: readonly TeamMember[], shared: SeatsShared | null = null) {
    super(game, me, team, shared);
    this.clicks = new DefenderClicks(me.player);
  }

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

export class DefenderClicks extends Clicks implements BaSim.DefenderClicks {
  stock(): Command {
    return { type: "interact", target: { kind: "dispenser" } };
  }

  takeFood(food: Food): Command {
    return { type: "interact", target: { kind: "dispenser", take: food } };
  }
}

function foodCount(me: PlayerView): number {
  return me.inventory.filter((item) => item !== null && isFood(item)).length;
}
