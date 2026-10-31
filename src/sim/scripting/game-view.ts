import type { TrapName } from "../commands";
import type { Game } from "../game";
import type { GroundItem } from "../ground-items";
import type { Food, ItemKind } from "../items";
import { npcCanSee } from "../map/line-of-sight";
import type { Player } from "../player";
import type { Direction, Runner } from "../runners/runner";
import { waveSeconds } from "../schedule";
import type { Trap } from "../trap";
import { tile, type Tile } from "../tile";

export type { Direction };

export interface ItemView {
  readonly kind: ItemKind;
  readonly tile: Tile;
}

export interface RunnerView {
  /** The spawn order, from 1. */
  readonly id: number;
  readonly position: Tile;
  readonly destination: Tile;
  /** The food the runner walks to eat, if any. */
  readonly target: ItemView | null;
  /** The tick of the runner's 10-tick cycle, from 1 on the tick it spawns. */
  readonly cycleTick: number;
  readonly dying: boolean;
  readonly freeMovements: readonly Direction[];
}

export interface TrapView {
  readonly charges: number;
  readonly needsRepair: boolean;
}

/**
 * What a script sees of the game. Reads return copies, so a script can't change the game. Ticks are game ticks as the
 * plugin logs number them.
 */
export class GameView {
  // # fields, unlike TypeScript's private ones, are out of a script's reach at runtime
  readonly #game: Game;

  constructor(game: Game) {
    this.#game = game;
  }

  /** The last tick that finished. Commands sent now apply on the next one. */
  get tick(): number {
    return this.#game.ticks;
  }

  /** The time the Ba Minigame wave timer shows. */
  get time(): number {
    return waveSeconds(this.tick);
  }

  get wave(): number {
    return this.#game.options.wave;
  }

  get call(): Food {
    return this.#game.call;
  }

  /** The runners in the arena, in spawn order. */
  get runners(): RunnerView[] {
    return this.#game.runners.list.map(viewRunner);
  }

  /** Returns the runner that spawned nth, from 1, even after it has left the arena. */
  runner(n: number): RunnerView | undefined {
    const runner = this.#game.runners.byId(n);
    return runner === undefined ? undefined : viewRunner(runner);
  }

  get runnersKilled(): number {
    return this.#game.runners.killed;
  }

  /** How many runners are still to kill, counting ones not spawned yet but not ones dying. */
  get runnersLeft(): number {
    return this.#game.runners.left;
  }

  get traps(): Record<TrapName, TrapView> {
    const { east, west } = this.#game.traps;
    return { east: viewTrap(east), west: viewTrap(west) };
  }

  /** Returns the items on the tile, oldest first. */
  groundAt(at: Tile): ItemView[] {
    return this.#game.ground.at(at).map(viewItem);
  }

  /** Returns whether a healer spawning now would see the tile. Temporary, until healers are NPCs with their own sight. */
  healerSpawnCanSee(at: Tile): boolean {
    return npcCanSee(this.#game.map, this.#game.layout.healerSpawn, at);
  }
}

/** What a script sees of its own player. */
export class PlayerView {
  readonly #player: Player;

  constructor(player: Player) {
    this.#player = player;
  }

  get position(): Tile {
    return copyTile(this.#player.position);
  }

  /** The end of the current path, if any. */
  get destination(): Tile | null {
    const { destination } = this.#player;
    return destination === null ? null : copyTile(destination);
  }

  /** Whether the player is neither walking to operate something nor busy with an activity, e.g. a repair. */
  get idle(): boolean {
    return this.#player.interaction === null && this.#player.activity === null;
  }

  get inventory(): (ItemKind | null)[] {
    return [...this.#player.inventory.slots];
  }

  count(kind: ItemKind): number {
    return this.#player.inventory.count(kind);
  }
}

function viewRunner(runner: Runner): RunnerView {
  return {
    id: runner.id,
    position: copyTile(runner.position),
    destination: copyTile(runner.destination),
    target: runner.target === null ? null : viewItem(runner.target),
    cycleTick: runner.cycleTick,
    dying: runner.dying,
    freeMovements: [...runner.freeMovements],
  };
}

function viewTrap(trap: Trap): TrapView {
  return { charges: trap.charges, needsRepair: trap.needsRepair };
}

function viewItem(item: GroundItem): ItemView {
  return { kind: item.kind, tile: copyTile(item.tile) };
}

function copyTile(t: Tile): Tile {
  return tile(t.x, t.y);
}
