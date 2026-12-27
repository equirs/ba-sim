import type { DefenderApi, Food, RunnerView, ScriptSteps, Tile } from "../../../core/api";
import { chebyshev, sameTile } from "../../../core/tile";
import { EAST_TRAP } from "../../../tiles";
import { foodsAt } from "./foods";
import { clearOtherFood } from "./leftover-prep";
import { FOODS } from "../../../mechanics";

/**
 * The trap food of a leftover runner cleanup, which has to be good food. The defender only knows the food it drops here
 * under the same call to be good, since food left from before may be from an earlier call. Runners eat the newest food
 * in a zone first, so the older food goes last.
 */
export class TrapFood {
  readonly #older = new Map<Food, number>();
  readonly #goodKinds = new Set<Food>();

  constructor(
    private readonly d: DefenderApi,
    readonly tile: Tile,
  ) {
    FOODS.forEach((food) => this.#older.set(food, foodsAt(d, tile, food)));
  }

  /** Returns how many of the foods on the tile the defender knows to be good. */
  goodCount(): number {
    let good = 0;
    for (const food of FOODS) {
      const now = foodsAt(this.d, this.tile, food);
      const older = Math.min(this.#older.get(food)!, now);
      this.#older.set(food, older);
      good += this.#goodKinds.has(food) ? now - older : 0;
    }
    return good;
  }

  /**
   * Returns whether the tile lacks a good food for each runner left. While a runner walks to food next to the trap or
   * stands on some, the top-up waits, since it could block the runner or draw others off a multikill.
   */
  short(): boolean {
    const { d } = this;
    const call = d.heard;
    if (call === null) {
      return false;
    }
    const atTrap = (at: Tile) => chebyshev(at, EAST_TRAP) <= 1;
    const eating = ({ dying, target, position }: RunnerView) =>
      !dying && ((target !== null && atTrap(target.tile)) || (atTrap(position) && foodsAt(d, position, call) > 0));
    return this.goodCount() < d.game.runnersLeft && !d.game.runners.some(eating);
  }

  /**
   * Drops good food here up to one for each runner left, then walks on to the tile off it. Stocks first without any of
   * the call. Stops on the way once the tile no longer runs short, e.g. as runners pick other food next to the trap.
   */
  *topUp(next: Tile): ScriptSteps {
    const { d } = this;
    if (d.me.count(yield* d.hearCall()) === 0) {
      yield* d.stock();
      return;
    }
    yield* clearOtherFood(d, this.tile);
    while (this.short() && !sameTile(d.me.position, this.tile)) {
      const heading = d.me.destination !== null && sameTile(d.me.destination, this.tile);
      yield* heading ? d.wait() : d.send(d.clicks.walk(this.tile));
    }
    if (!this.short()) {
      return;
    }
    const call = yield* d.hearCall();
    const foods = Math.min(d.me.count(call), d.game.runnersLeft - this.goodCount());
    this.#goodKinds.add(call);
    yield* d.send(...d.clicks.drop(call, foods), d.clicks.walk(next));
  }
}
