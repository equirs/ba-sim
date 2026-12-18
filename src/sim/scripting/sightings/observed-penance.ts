import type { Game } from "../../game";
import type { CombatNpc } from "../../penance/combat-npcs/combat-npc";
import type { CombatNpcs } from "../../penance/combat-npcs/combat-npcs";
import type { Runner } from "../../penance/runners/runner";
import type { Player } from "../../player/player";
import type { Tile } from "../../tile";
import { inRenderDistance } from "../../player/render-distance";
import type { Slot } from "../../player/scroll-order";
import type { CombatNpcView, HealerView, RunnerView } from "../module/core/api";
import type { Command } from "../module/core/commands";
import { viewCombatNpc, viewRunner } from "../penance-view-builders";
import { HealerSightings } from "./healer-sightings";
import { NpcSightings } from "./npc-sightings";
import { withTrueIds } from "./npc-ids";

/** One player's view of the penance, as they could tell them apart. */
export class ObservedPenance {
  readonly #healers: HealerSightings;
  readonly #runners: NpcSightings<Runner, RunnerView>;
  readonly #fighters: NpcSightings<CombatNpc, CombatNpcView>;
  readonly #rangers: NpcSightings<CombatNpc, CombatNpcView>;
  #named: { readonly from: readonly HealerView[]; readonly list: readonly HealerView[] } | null = null;
  #combat: { readonly from: readonly CombatNpcView[][]; readonly list: readonly CombatNpcView[] } | null = null;

  constructor(
    game: Game,
    viewer: Player,
    slotOf: (player: Player | null) => Slot | null,
    seenAt: (player: Player) => Tile,
  ) {
    const tick = () => game.ticks;
    this.#healers = new HealerSightings(game, viewer, seenAt);
    const runners = {
      alive: () => game.runners.list,
      // the client's list, in the order the player sees them
      inView: (alive: readonly Runner[]) =>
        game.npcOrder(viewer).filter((npc): npc is Runner => alive.includes(npc as Runner)),
      spawnTile: game.layout.runnerSpawn,
      killed: () => game.runners.killed,
      view: (runner: Runner) => viewRunner(game, runner),
    };
    this.#runners = new NpcSightings(runners, tick);
    const combat = (group: CombatNpcs) => ({
      alive: () => group.list,
      inView: (alive: readonly CombatNpc[]) =>
        alive.filter(({ position }) => inRenderDistance(viewer.position, position)),
      spawnTile: group.spawnTile,
      killed: () => group.killed,
      view: (npc: CombatNpc) => viewCombatNpc(game, npc, slotOf),
    });
    this.#fighters = new NpcSightings(combat(game.combat.fighter), tick);
    this.#rangers = new NpcSightings(combat(game.combat.ranger), tick);
  }

  /** Takes in what the player sees this tick. The game calls it once a tick, before the scripts read. */
  observe(): void {
    this.#runners.observe();
    this.#fighters.observe();
    this.#rangers.observe();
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

  /** Returns the fighters, then the rangers, in view. */
  get combatNpcs(): readonly CombatNpcView[] {
    const from = [this.#fighters.views, this.#rangers.views] as CombatNpcView[][];
    if (this.#combat === null || this.#combat.from.some((views, i) => views !== from[i])) {
      this.#combat = { from, list: Object.freeze(from.flat()) };
    }
    return this.#combat.list;
  }

  /** Returns the command with the NPC it names by the player's guess changed to the true one. */
  withTrueIds(command: Command): Command {
    return withTrueIds(command, {
      healer: (guess) => this.#healers.trueId(guess),
      runner: (guess) => this.#runners.trueId(guess),
      fighter: (guess) => this.#fighters.trueId(guess),
      ranger: (guess) => this.#rangers.trueId(guess),
    });
  }

  #withRunnerGuess(healer: HealerView): HealerView {
    const { target } = healer;
    if (target?.kind !== "runner") {
      return healer;
    }
    return { ...healer, target: { kind: "runner", id: this.#runners.guessOf(target.id) } };
  }
}
