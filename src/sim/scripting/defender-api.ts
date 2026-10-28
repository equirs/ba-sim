import type { Command, Target, TrapName } from "../commands";
import type { Game } from "../game";
import { FOODS, isFood, type Food, type ItemKind } from "../items";
import type { Player } from "../player";
import { CYCLE_LENGTH, type Direction, type Runner } from "../runners/runner";
import { sameTile, type Tile } from "../tile";
import { previewMovement } from "../prediction";
import { waveSeconds } from "../schedule";
import type { ScriptSteps } from "./script";

export interface ScriptNote {
  readonly label: string;
  readonly tick: number;
}

// how long a wait gives up after, so a script that waits for something that never happens still ends
const WAIT_LIMIT = 300;

/**
 * What a defender script can see and do. Waits are generators to use with `yield*`; each yielded tick is one game
 * tick. Ticks here are game ticks as the plugin logs number them, and cycle ticks follow the runner spawn grid.
 */
export class DefenderApi {
  /** Points the script recorded, e.g. when it reached a tile, for sweep reports. */
  readonly notes: ScriptNote[] = [];

  constructor(
    readonly game: Game,
    readonly player: Player,
  ) {}

  /** The last tick that finished. Commands sent now apply on the next one. */
  get tick(): number {
    return this.game.ticks;
  }

  get call(): Food {
    return this.game.call;
  }

  /** Returns the food the script drops as bad food, which doesn't match the call. */
  get badFood(): Food {
    return FOODS.find((food) => food !== this.call)!;
  }

  /** Returns the cycle tick of the last tick that finished, with 1 on runner spawn ticks. */
  get cycleTick(): number {
    return (this.game.ticks % CYCLE_LENGTH) + 1;
  }

  /** Returns the runner that spawned nth, from 1, while it is in the arena. */
  runner(n: number): Runner | undefined {
    return this.game.runners.list.find((runner) => runner.id === n);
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
    // the timer counts in 0.6s steps, so round to the tick it shows the time on
    yield* this.waitUntil(() => this.tick >= Math.round(seconds / 0.6));
  }

  /** Returns the time the Ba Minigame wave timer shows. */
  get time(): number {
    return waveSeconds(this.tick);
  }

  /** Waits until the given cycle tick has just finished, e.g. 1 to click on the multikill tick. */
  *waitForCycleTick(cycleTick: number): ScriptSteps {
    yield* this.waitUntil(() => this.cycleTick === cycleTick, CYCLE_LENGTH);
  }

  /** Starts walking without waiting, e.g. to drop food on the way. */
  *startWalking(to: Tile): ScriptSteps {
    yield* this.send({ type: "walk", target: to });
  }

  /** Waits until the player's true tile is the tile, e.g. to drop food that lands a step further along the path. */
  *waitUntilOn(at: Tile): ScriptSteps<boolean> {
    return yield* this.waitUntil(() => sameTile(this.player.position, at));
  }

  /** Walks to the tile and waits to arrive, or for the path to end if it can't be reached. */
  *walkTo(to: Tile): ScriptSteps {
    yield* this.startWalking(to);
    yield* this.waitUntil(() => sameTile(this.player.position, to) || this.player.destination === null);
  }

  /** Drops food matching the call, a few per tick, and waits for the last to land. */
  *dropCall(count: number, perTick = 1): ScriptSteps {
    yield* this.drop(this.call, count, perTick);
  }

  /** Drops food that doesn't match the call, e.g. for a trail nothing should eat. */
  *dropBad(count: number, perTick = 1): ScriptSteps {
    yield* this.drop(this.badFood, count, perTick);
  }

  /**
   * Drops one bad food on the tile once the player stands on it, e.g. a trail dropped while running past. A drop lands
   * on the true tile the player clicked from, so this waits for the path to stop there, or to end.
   */
  *dropBadOn(at: Tile): ScriptSteps {
    yield* this.waitUntil(() => sameTile(this.player.position, at) || this.player.destination === null);
    yield* this.dropBad(1);
  }

  /** Drops food matching the call on the destination once the player arrives, all at once. */
  *dropCallOnArrival(count: number, thenWalkTo?: () => Tile | null): ScriptSteps {
    yield* this.dropOnArrival(this.call, count, thenWalkTo);
  }

  /**
   * Drops food on the destination once the player arrives. Given a next tile, walks on in the same tick, as fast
   * players click both while standing there: the drop lands before that tick's movement.
   */
  *dropOnArrival(kind: ItemKind, count: number, thenWalkTo?: () => Tile | null): ScriptSteps {
    yield* this.waitUntil(() => this.ticksToArrive() === 0);
    const next = thenWalkTo?.() ?? null;
    yield [...this.dropCommands(kind, count), ...(next === null ? [] : [{ type: "walk", target: next } as const])];
  }

  /** Returns how many ticks the player's current path takes, 0 when standing still. */
  ticksToArrive(): number {
    return previewMovement(this.game, this.player, []).landings.length;
  }

  *drop(kind: ItemKind, count: number, perTick = 1): ScriptSteps {
    const commands = this.dropCommands(kind, count);
    for (let i = 0; i < commands.length; i += perTick) {
      yield commands.slice(i, i + perTick);
    }
  }

  /** Drops food and walks on in the same tick, so the food lands on the player's tile before they move. */
  *dropAndWalk(kind: ItemKind, count: number, to: Tile): ScriptSteps {
    yield [...this.dropCommands(kind, count), { type: "walk", target: to }];
  }

  private dropCommands(kind: ItemKind, count: number): Command[] {
    const slots = this.player.inventory.slots.flatMap((item, slot) => (item === kind ? [slot] : [])).slice(0, count);
    return slots.map((slot) => ({ type: "drop", slot }));
  }

  /** Stocks up and waits until the food is in the inventory. */
  *stock(): ScriptSteps {
    const before = this.foodCount();
    yield* this.operate({ kind: "dispenser" }, () => this.foodCount() > before);
  }

  /** Picks up an item and waits until it is in the inventory. */
  *take(at: Tile, kind: ItemKind): ScriptSteps {
    const before = this.player.inventory.count(kind);
    yield* this.operate({ kind: "ground-item", tile: at, item: kind }, () => this.player.inventory.count(kind) > before);
  }

  /** Does the zombie hand emote, which stalls movement. */
  *emote(): ScriptSteps {
    yield* this.send({ type: "emote" });
  }

  /** Repairs the trap and waits until the repair finishes. */
  *repair(trap: TrapName = "east"): ScriptSteps {
    yield* this.send({ type: "interact", target: { kind: "trap", trap } });
    yield* this.waitUntil(() => this.player.activity === null && this.player.interaction === null);
  }

  /** Waits for runner n's first free movement and returns its direction, or null if it never makes one. */
  *firstMovementOf(n: number): ScriptSteps<Direction | null> {
    yield* this.waitUntil(() => (this.game.runners.byId(n)?.freeMovements.length ?? 0) > 0);
    return this.game.runners.byId(n)?.freeMovements[0] ?? null;
  }

  // waits until done, or until the interaction and anything it started have ended without it
  private *operate(target: Target, done: () => boolean): ScriptSteps {
    yield* this.send({ type: "interact", target });
    yield* this.waitUntil(() => done() || (this.player.interaction === null && this.player.activity === null));
  }

  private foodCount(): number {
    return this.player.inventory.slots.filter((item) => item !== null && isFood(item)).length;
  }
}
