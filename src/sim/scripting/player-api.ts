import type { Command, Target } from "../commands";
import type { Game } from "../game";
import type { Food, ItemKind } from "../items";
import type { Player } from "../player";
import { previewMovement } from "../prediction";
import type { Direction } from "../runners/runner";
import { waveTick } from "../schedule";
import type { StallName } from "../stalls";
import { sameTile, type Tile } from "../tile";
import type * as BaSim from "./module/api";
import type { ScriptSteps } from "./module/api";
import { Clicks } from "./clicks";
import type { LineWait } from "./line-trace";
import { markChange, type MarkChange } from "./script-marks";
import { GameView, PlayerView } from "./game-view";

export interface ScriptNote {
  readonly label: string;
  readonly tick: number;
}

// how long a wait gives up after, so a script that waits for something that never happens still ends
const WAIT_LIMIT = 300;

export class PlayerApi implements BaSim.PlayerApi {
  /** Points the script recorded with `note`. */
  readonly notes: ScriptNote[] = [];
  /** The tiles the script marked and unmarked. */
  readonly markChanges: MarkChange[] = [];
  /** Where the script waited, which its loader records. */
  readonly waits: LineWait[] = [];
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

  mark(at: Tile, label?: string, color?: string): void {
    this.markChanges.push(markChange(this.tick, at, { label, color }));
  }

  unmark(at: Tile): void {
    this.markChanges.push(markChange(this.tick, at, null));
  }

  note(label: string): void {
    this.notes.push({ label, tick: this.tick });
  }

  *send(...commands: Command[]): ScriptSteps {
    yield commands;
  }

  *wait(ticks = 1): ScriptSteps {
    for (let i = 0; i < ticks; i++) {
      yield [];
    }
  }

  *waitUntil(condition: () => boolean, limit = WAIT_LIMIT): ScriptSteps<boolean> {
    for (let i = 0; i < limit && !condition(); i++) {
      yield [];
    }
    return condition();
  }

  *waitUntilTime(seconds: number): ScriptSteps {
    yield* this.waitUntil(() => this.tick >= waveTick(seconds));
  }

  *startWalking(to: Tile): ScriptSteps {
    yield* this.send(this.clicks.walk(to));
  }

  *waitUntilOn(at: Tile): ScriptSteps<boolean> {
    return yield* this.waitUntil(() => sameTile(this.me.position, at));
  }

  *walkTo(to: Tile): ScriptSteps {
    yield* this.startWalking(to);
    yield* this.waitUntil(() => sameTile(this.me.position, to) || this.me.destination === null);
  }

  ticksToArrive(): number {
    return previewMovement(this.#game, this.#player, []).landings.length;
  }

  *drop(kind: ItemKind, count: number, perTick = 1): ScriptSteps {
    const commands = this.clicks.drop(kind, count);
    for (let i = 0; i < commands.length; i += perTick) {
      yield commands.slice(i, i + perTick);
    }
  }

  *dropOnArrival(kind: ItemKind, count: number, thenWalkTo?: () => Tile | null): ScriptSteps {
    yield* this.waitUntil(() => this.ticksToArrive() === 0);
    const next = thenWalkTo?.() ?? null;
    yield [...this.clicks.drop(kind, count), ...(next === null ? [] : [this.clicks.walk(next)])];
  }

  *dropAndWalk(kind: ItemKind, count: number, to: Tile): ScriptSteps {
    yield [...this.clicks.drop(kind, count), this.clicks.walk(to)];
  }

  *take(at: Tile, kind: ItemKind): ScriptSteps {
    const before = this.me.count(kind);
    yield* this.operate({ kind: "ground-item", tile: at, item: kind }, () => this.me.count(kind) > before);
  }

  *emote(): ScriptSteps {
    yield* this.send(this.clicks.emote());
  }

  *stall(name: StallName): ScriptSteps {
    yield* this.send(this.clicks.stall(name));
  }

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
