import type { RunnerView, Tile } from "../../ba-sim/core/api";
import { nextTimers, type RunnerTimersView } from "../../ba-sim/utils/penance/runner-timers";
import type { Game } from "../../sim/game";
import { seesItem, type GroundItem } from "../../sim/items/ground-items";
import type { Runner } from "../../sim/penance/runners/runner";
import type { Player } from "../../sim/player/player";
import { sameTile } from "../../sim/tile";
import { copyTile, viewItem } from "../views/penance-view-builders";

interface Trail {
  readonly food: GroundItem;
  readonly tiles: readonly Tile[];
}

/** Where a runner goes, as far as one player can tell, and the hunt timer they expect if it differs. */
type RunnerWalk = Pick<RunnerView, "target" | "destination" | "trail"> &
  Partial<Pick<RunnerView, "hunting" | "huntTimer">>;

/**
 * One player's view of where the runners go. They know the target if they see the food, since runners search in a fixed
 * order. Otherwise they only see the runner walk.
 */
export class RunnerTrails {
  readonly #game: Game;
  readonly #viewer: Player;
  #trails = new Map<Runner, Trail>();
  // the timers of runners that found food without the player noticing yet
  #expected = new Map<Runner, RunnerTimersView>();

  constructor(game: Game, viewer: Player) {
    this.#game = game;
    this.#viewer = viewer;
  }

  /** Takes in the steps of the runners in view. The game calls it once a tick, before the scripts read. */
  observe(inView: readonly Runner[]): void {
    const trails = new Map<Runner, Trail>();
    for (const runner of inView) {
      const trail = this.#longer(runner);
      if (trail !== null) {
        trails.set(runner, trail);
      }
    }
    this.#trails = trails;
    const expected = new Map<Runner, RunnerTimersView>();
    for (const runner of inView) {
      const timers = this.#timersExpected(runner);
      if (timers !== null) {
        expected.set(runner, timers);
      }
    }
    this.#expected = expected;
  }

  walkOf(runner: Runner): RunnerWalk {
    const { target, position, destination } = runner;
    const trail = this.#trails.get(runner);
    if (trail !== undefined) {
      return { target: null, destination: null, trail: trail.tiles };
    }
    const expected = this.#expected.get(runner);
    const timers = expected && { hunting: expected.hunting, huntTimer: expected.huntTimer };
    if (target !== null && !this.#sees(target)) {
      // it hasn't moved since it found the food, e.g. behind a player
      return { target: null, destination: copyTile(position), trail: [], ...timers };
    }
    return {
      target: target === null ? null : viewItem(target),
      destination: copyTile(destination),
      trail: [],
      ...timers,
    };
  }

  // the runner's trail with this tick's step, or null if it isn't walking to food out of the player's sight
  #longer(runner: Runner): Trail | null {
    const { target, position, previousPosition } = runner;
    if (target === null || this.#sees(target)) {
      return null;
    }
    const last = this.#trails.get(runner);
    const known = last?.food === target ? last : null;
    if (sameTile(position, previousPosition)) {
      return known;
    }
    return { food: target, tiles: [...(known?.tiles ?? [copyTile(previousPosition)]), copyTile(position)] };
  }

  // The timers as if the runner still hunts, or null if the player knows the real ones. Losing the food before the
  // runner moves doesn't show either, so they last until it moves, eats or dies.
  #timersExpected(runner: Runner): RunnerTimersView | null {
    const { target, timers, position, previousPosition, speech, dying } = runner;
    const { ticks } = this.#game;
    if (this.#trails.has(runner) || !sameTile(position, previousPosition) || speech?.tick === ticks || dying) {
      return null;
    }
    const last = this.#expected.get(runner);
    if (last !== undefined) {
      return runner.stun.holds(ticks) ? last : nextTimers(last);
    }
    if (target === null || this.#sees(target)) {
      return null;
    }
    const { coreTimer, npcInt, huntTimer } = timers;
    return { coreTimer, npcInt, hunting: npcInt === 0, huntTimer };
  }

  #sees(food: GroundItem): boolean {
    return seesItem(this.#viewer, this.#game.ticks, food);
  }
}
