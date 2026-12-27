import { RunnerSpawns } from "./runner-spawns";
import type { HealerNews } from "../calls/needed-calls";
import type { HealerPlan } from "../healer-plan";
import type { Game } from "../../sim/game";
import type { CombatNpc } from "../../sim/penance/combat-npcs/combat-npc";
import type { CombatNpcs } from "../../sim/penance/combat-npcs/combat-npcs";
import type { Runner } from "../../sim/penance/runners/runner";
import type { Player } from "../../sim/player/player";
import type { Tile } from "../../sim/tile";
import { inRenderDistance } from "../../sim/player/render-distance";
import type { Slot } from "../../sim/player/scroll-order";
import type { CombatNpcView, HealerView, RunnerView } from "../../ba-sim/core/api";
import type { UseOn } from "../../sim/commands/commands";
import type { Command } from "../../ba-sim/core/commands";
import { viewCombatNpc, viewRunner } from "../views/penance-view-builders";
import { HealerSightings } from "./healer-sightings";
import { NpcSightings } from "./npc-sightings";
import { trueNpc, withTrueIds, type TrueIds } from "./npc-ids";

/** One player's view of the penance, as they could tell them apart. */
/** What the viewer knows of their team. */
export interface ObservedTeam {
  readonly slotOf: (player: Player | null) => Slot | null;
  readonly seenAt: (player: Player) => Tile;
  readonly plan: HealerPlan | null;
}

export class ObservedPenance {
  readonly #healers: HealerSightings;
  readonly #runnerSpawns: RunnerSpawns;
  readonly #runners: NpcSightings<Runner, RunnerView>;
  readonly #fighters: NpcSightings<CombatNpc, CombatNpcView>;
  readonly #rangers: NpcSightings<CombatNpc, CombatNpcView>;
  #named: { readonly from: readonly HealerView[]; readonly list: readonly HealerView[] } | null = null;
  #combat: { readonly from: readonly CombatNpcView[][]; readonly list: readonly CombatNpcView[] } | null = null;

  /**
   * Takes how to find a player's slot, where the viewer last saw each player, and the healer code's plan the team
   * knows, if any.
   */
  constructor(game: Game, viewer: Player, { slotOf, seenAt, plan }: ObservedTeam) {
    const tick = () => game.ticks;
    const runnerSpawns = new RunnerSpawns(game, viewer);
    this.#runnerSpawns = runnerSpawns;
    this.#healers = new HealerSightings(game, viewer, seenAt, plan);
    const runners = {
      alive: () => game.runners.list,
      // the client's list, in the order the player sees them
      inView: (alive: readonly Runner[]) =>
        game.npcOrder(viewer).filter((npc): npc is Runner => alive.includes(npc as Runner)),
      spawnTile: game.layout.runnerSpawn,
      killed: () => game.runners.killed,
      view: (runner: Runner) => viewRunner(game, runner),
      spawns: runnerSpawns,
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

  /** Returns the healer counts as the player knows them. */
  get healerCounts(): {
    readonly out: number;
    readonly killed: number;
    readonly toSpawn: number;
    readonly missedReserves: readonly number[];
    readonly healerNews: HealerNews;
  } {
    return this.#healers;
  }

  /** Returns the runner counts as the player knows them. */
  get runnerCounts(): RunnerSpawns {
    return this.#runnerSpawns;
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
    return withTrueIds(command, this.#trueIds);
  }

  /** Returns the target with the NPC's guessed id, if it is one, changed to the true one. */
  trueTarget(target: UseOn): UseOn {
    return trueNpc(target, this.#trueIds);
  }

  get #trueIds(): TrueIds {
    return {
      healer: (guess) => this.#healers.trueId(guess),
      runner: (guess) => this.#runners.trueId(guess),
      fighter: (guess) => this.#fighters.trueId(guess),
      ranger: (guess) => this.#rangers.trueId(guess),
    };
  }

  #withRunnerGuess(healer: HealerView): HealerView {
    const { target } = healer;
    if (target?.kind !== "runner") {
      return healer;
    }
    return { ...healer, target: { kind: "runner", id: this.#runners.guessOf(target.id) } };
  }
}
