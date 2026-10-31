import type { Command, Target } from "../commands";
import type { Game } from "../game";
import type { Food, ItemKind } from "../items";
import type { Player } from "../player";
import { previewMovement } from "../prediction";
import type { Direction } from "../runners/runner";
import { waveTick } from "../schedule";
import type { StallName } from "../stalls";
import { sameTile, type Tile } from "../tile";
import { Clicks } from "./clicks";
import { GameView, PlayerView } from "./game-view";
import type { ScriptSteps } from "./script";

export interface ScriptNote {
  readonly label: string;
  readonly tick: number;
}

// how long a wait gives up after, so a script that waits for something that never happens still ends
const WAIT_LIMIT = 300;

/**
 * What a script can see and do in any role. Waits are generators to use with `yield*`; each yielded tick is one game
 * tick.
 */
export class PlayerApi {
  /** Points the script recorded, e.g. when it reached a tile, for sweep reports. */
  readonly notes: ScriptNote[] = [];
  readonly clicks: Clicks;
  readonly game: GameView;
  readonly me: PlayerView;
  // # fields, unlike TypeScript's private ones, are out of a script's reach at runtime
  readonly #game: Game;
  readonly #player: Player;

  constructor(game: Game, player: Player) {
    this.#game = game;
    this.#player = player;
    this.game = new GameView(game);
    this.me = new PlayerView(player);
    this.clicks = new Clicks(player);
  }

  get tick(): number {
    return this.game.tick;
  }

  get time(): number {
    return this.game.time;
  }

  get call(): Food {
    return this.game.call;
  }

  /** Records that the script reached a point, with the last finished tick. */
  note(label: string): void {
    this.notes.push({ label, tick: this.tick });
  }

  /** Sends commands and waits one tick, while they apply. */
  *send(...commands: Command[]): ScriptSteps {
    yield commands;
  }

  *wait(ticks = 1): ScriptSteps {
    for (let i = 0; i < ticks; i++) {
      yield [];
    }
  }

  /** Waits until the condition holds after a tick, or gives up after a long time. Returns whether it held. */
  *waitUntil(condition: () => boolean, limit = WAIT_LIMIT): ScriptSteps<boolean> {
    for (let i = 0; i < limit && !condition(); i++) {
      yield [];
    }
    return condition();
  }

  /**
   * Waits until the Ba Minigame wave timer shows the time, so a command sent next is a click at that time (e.g. 24.0
   * to step off the trap for a multikill).
   */
  *waitUntilTime(seconds: number): ScriptSteps {
    yield* this.waitUntil(() => this.tick >= waveTick(seconds));
  }

  /** Starts walking without waiting, e.g. to drop food on the way. */
  *startWalking(to: Tile): ScriptSteps {
    yield* this.send(this.clicks.walk(to));
  }

  /** Waits until the player's true tile is the tile, e.g. to drop food that lands a step further along the path. */
  *waitUntilOn(at: Tile): ScriptSteps<boolean> {
    return yield* this.waitUntil(() => sameTile(this.me.position, at));
  }

  /** Walks to the tile and waits to arrive, or for the path to end if it can't be reached. */
  *walkTo(to: Tile): ScriptSteps {
    yield* this.startWalking(to);
    yield* this.waitUntil(() => sameTile(this.me.position, to) || this.me.destination === null);
  }

  /** Returns how many ticks the player's current path takes, 0 when standing still. */
  ticksToArrive(): number {
    return previewMovement(this.#game, this.#player, []).landings.length;
  }

  *drop(kind: ItemKind, count: number, perTick = 1): ScriptSteps {
    const commands = this.clicks.drop(kind, count);
    for (let i = 0; i < commands.length; i += perTick) {
      yield commands.slice(i, i + perTick);
    }
  }

  /**
   * Drops items on the destination once the player arrives. Given a next tile, walks on in the same tick, as fast
   * players click both while standing there: the drop lands before that tick's movement.
   */
  *dropOnArrival(kind: ItemKind, count: number, thenWalkTo?: () => Tile | null): ScriptSteps {
    yield* this.waitUntil(() => this.ticksToArrive() === 0);
    const next = thenWalkTo?.() ?? null;
    yield [...this.clicks.drop(kind, count), ...(next === null ? [] : [this.clicks.walk(next)])];
  }

  /** Drops items and walks on in the same tick, so they land on the player's tile before they move. */
  *dropAndWalk(kind: ItemKind, count: number, to: Tile): ScriptSteps {
    yield [...this.clicks.drop(kind, count), this.clicks.walk(to)];
  }

  /** Picks up an item and waits until it is in the inventory. */
  *take(at: Tile, kind: ItemKind): ScriptSteps {
    const before = this.me.count(kind);
    yield* this.operate({ kind: "ground-item", tile: at, item: kind }, () => this.me.count(kind) > before);
  }

  /** Does the zombie hand emote, which stalls movement. */
  *emote(): ScriptSteps {
    yield* this.send(this.clicks.emote());
  }

  /** Starts a stall, e.g. a skillcape emote, which freezes the player. A scroller's stall also delays the wave. */
  *stall(name: StallName): ScriptSteps {
    yield* this.send(this.clicks.stall(name));
  }

  /** Waits for runner n's first free movement and returns its direction, or null if it never makes one. */
  *firstMovementOf(n: number): ScriptSteps<Direction | null> {
    yield* this.waitUntil(() => (this.game.runner(n)?.freeMovements.length ?? 0) > 0);
    return this.game.runner(n)?.freeMovements[0] ?? null;
  }

  /** Operates the target, then waits until done, or until the player is idle without it. */
  protected *operate(target: Target, done: () => boolean): ScriptSteps {
    yield* this.send({ type: "interact", target });
    yield* this.waitUntil(() => done() || this.me.idle);
  }
}
