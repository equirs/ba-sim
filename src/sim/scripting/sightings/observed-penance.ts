import type { Game } from "../../game";
import type { Player } from "../../player/player";
import type { HealerView, RunnerView } from "../module/core/api";
import type { Command } from "../module/core/commands";
import { HealerSightings } from "./healer-sightings";
import { withTrueIds } from "./npc-ids";
import { RunnerSightings } from "./runner-sightings";

/** One player's view of the healers and runners, as they could tell them apart. */
export class ObservedPenance {
  readonly #healers: HealerSightings;
  readonly #runners: RunnerSightings;
  #named: { readonly from: readonly HealerView[]; readonly list: readonly HealerView[] } | null = null;

  constructor(game: Game, viewer: Player) {
    this.#healers = new HealerSightings(game, viewer);
    this.#runners = new RunnerSightings(game, viewer);
  }

  /** Takes in what the player sees this tick. The game calls it once a tick, before the scripts read. */
  observe(): void {
    this.#runners.observe();
    this.#healers.observe();
  }

  /** Returns the healers in view, with a runner they follow named by the player's guess too. */
  get healers(): readonly HealerView[] {
    const from = this.#healers.views;
    if (this.#named?.from !== from) {
      this.#named = { from, list: Object.freeze(from.map((healer) => this.#withRunnerGuess(healer))) };
    }
    return this.#named.list;
  }

  get runners(): readonly RunnerView[] {
    return this.#runners.views;
  }

  /** Returns the command with the healer or runner it names by the player's guess changed to the true one. */
  withTrueIds(command: Command): Command {
    const healer = (guess: number) => this.#healers.trueId(guess);
    const runner = (guess: number) => this.#runners.trueId(guess);
    return withTrueIds(command, { healer, runner });
  }

  #withRunnerGuess(healer: HealerView): HealerView {
    const { target } = healer;
    return target?.kind === "runner"
      ? { ...healer, target: { kind: "runner", id: this.#runners.guessOf(target.id) } }
      : healer;
  }
}
