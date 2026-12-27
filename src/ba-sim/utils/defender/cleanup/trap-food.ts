import type { DefenderApi, Food, RunnerView, ScriptSteps, Tile } from "../../../core/api";
import { chebyshev, sameTile } from "../../../core/tile";
import { EAST_TRAP } from "../../../tiles";
import { foodsAt } from "./foods";
import { clearOtherFood } from "./leftover-prep";
import { FOODS } from "../../../mechanics";

/**
 * The trap food during a leftover runner cleanup, which has to be good food. The defender only trusts food it dropped
 * under the current call, since older food may be from an earlier one. Runners eat the newest food in a zone first, so
 * the older food goes last.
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
   * Returns whether the tile has fewer good foods than there are runners left. The top-up waits while a runner is
   * walking to food next to the trap or standing on some, since it could block the runner or draw others off a
   * multikill.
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
   * Drops good food here until there's one for each runner left, then walks off the tile. Stocks up first if the
   * defender has none of the called food. Stops on the way if the tile no longer runs short, e.g. as runners pick other
   * food next to the trap.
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
      yield* heading ? d.wait() : d.startWalking(this.tile);
    }
    if (!this.short()) {
      return;
    }
    const call = yield* d.hearCall();
    const foods = Math.min(d.me.count(call), d.game.runnersLeft - this.goodCount());
    this.#goodKinds.add(call);
    yield* d.dropAndWalk(foods, next, call);
  }
}
