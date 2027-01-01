import { FOODS, isFood, type Food, type ItemKind, type PoisonFood } from "../../sim/items/items";
import type * as BaSim from "../../ba-sim/core/api";
import type { ScriptSteps } from "../../ba-sim/core/api";
import type { PlayerView } from "../views/player-view";
import type { Command, TrapName } from "../../sim/commands/commands";
import type { Game } from "../../sim/game";
import type { Tile } from "../../sim/tile";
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

  // the sandbox passes a missing kind as null
  override *drop(count: number, kind?: ItemKind | null): ScriptSteps {
    const { item, walkOn } = kind ? { item: kind, walkOn: null } : yield* this.#hearFoodHere();
    const commands = [...this.clicks.drop(count, item), ...(walkOn === null ? [] : [this.clicks.walk(walkOn)])];
    if (commands.length > 0) {
      yield commands;
    }
  }

  // the heard food, stopped on the player's tile until it's heard, and the destination to walk on to after the drop
  *#hearFoodHere(): ScriptSteps<{ item: Food; walkOn: Tile | null }> {
    const walkOn = this.heard === null ? this.me.destination : null;
    if (walkOn !== null) {
      yield [this.clicks.walk(this.me.position)];
    }
    return { item: yield* this.hearCall(), walkOn };
  }

  *dropOnArrival(
    count: number,
    thenWalkTo: Tile | (() => Tile | null) | null = null,
    kind?: ItemKind | null,
  ): ScriptSteps {
    yield* this.waitFor(() => this.ticksToArrive() === 0, "to arrive");
    const dropped = kind ?? (yield* this.hearCall());
    const next = typeof thenWalkTo === "function" ? thenWalkTo() : thenWalkTo;
    yield [...this.clicks.drop(count, dropped), ...(next === null ? [] : [this.clicks.walk(next)])];
  }

  *dropAndWalk(count: number, to: Tile, kind?: ItemKind | null): ScriptSteps {
    const item = kind ?? (yield* this.#hearFoodHere()).item;
    yield [...this.clicks.drop(count, item), this.clicks.walk(to)];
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

  repair(trap: TrapName = "east"): Command {
    return { type: "interact", target: { kind: "trap", trap } };
  }
}

function foodCount(me: PlayerView): number {
  return me.inventory.filter((item) => item !== null && isFood(item)).length;
}
