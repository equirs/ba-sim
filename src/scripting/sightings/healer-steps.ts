import { nearestSide } from "../../ba-sim/utils/penance/healer-targets";
import { suspicionOf, type FacingWatcher } from "../../ba-sim/utils/penance/target-guesses";
import type { HealerView } from "../../ba-sim/core/api";
import type { Game } from "../../sim/game";
import { penanceStep } from "../../sim/penance/penance-step";
import type { Slot } from "../../sim/player/scroll-order";
import { sameTile, type Tile } from "../../sim/tile";

// what a player sees that shows who the healers could be facing
type Surroundings = Pick<FacingWatcher["game"], "runners" | "players" | "npcCanSee">;

/**
 * The healers' next steps as one player expects them: toward the target each seems to have from the way it faces, or
 * on the way it was going without one.
 */
export class HealerSteps {
  readonly #game: Game;
  readonly #watcher: FacingWatcher;
  #from: readonly HealerView[] = [];
  #expected: readonly HealerView[] = [];

  constructor(game: Game, slot: Slot, surroundings: Surroundings) {
    this.#game = game;
    const from = () => this.#from;
    this.#watcher = {
      me: { slot },
      game: {
        get tick() {
          return game.ticks;
        },
        get healers() {
          return from();
        },
        combatNpcs: [],
        get runners() {
          return surroundings.runners;
        },
        players: (role) => surroundings.players(role),
        npcCanSee: (at, to) => surroundings.npcCanSee(at, to),
      },
    };
  }

  /** Returns the views with the steps toward the likely targets, given ones that keep going the way they were. */
  expected(healers: readonly HealerView[]): readonly HealerView[] {
    if (healers !== this.#from) {
      this.#from = healers;
      this.#expected = Object.freeze(healers.map((healer) => this.#towardTarget(healer)));
    }
    return this.#expected;
  }

  #towardTarget(healer: HealerView): HealerView {
    const target = suspicionOf(this.#watcher, healer)?.suspects[0];
    return target === undefined
      ? healer
      : { ...healer, nextPosition: this.#stepToward(healer.position, target.position) };
  }

  // a healer on its target's tile steps off it a random way
  #stepToward(from: Tile, target: Tile): Tile {
    return sameTile(from, target) ? from : penanceStep(this.#game, from, nearestSide(from, target));
  }
}
