import type { Command } from "./sim/commands";
import { InputQueue, type Controller } from "./sim/controller";
import { Game, type GameOptions } from "./sim/game";
import type { ItemKind } from "./sim/items";
import type { Recording } from "./sim/scripting/scripted-game";
import { scriptSource } from "./sim/scripting/script-export";

/**
 * Owns the current game and records the defender's commands per tick, so the wave can be rebuilt at any earlier
 * tick by replaying them from the seed. Playing on after a rewind replays the recorded future; new input while
 * rewound replaces it. A script's recording loads as the recorded future, with its teammates replaying their commands.
 */
export class Timeline {
  game: Game;
  private readonly input = new InputQueue();
  private readonly log = new Map<number, readonly Command[]>();
  /** The latest tick reached on the current branch. */
  private latest = 0;
  private readonly controller: Controller = { takeCommands: (game) => this.commandsFor(game.ticks) };

  private recording: Recording | null = null;

  constructor(private options: GameOptions) {
    this.game = this.build();
  }

  get latestTick(): number {
    return this.latest;
  }

  push(command: Command): void {
    this.input.push(command);
  }

  /** Returns the defender's inventory as the client shows it, where a dragged item moves only on the next tick. */
  get shownInventory(): readonly (ItemKind | null)[] {
    return this.game.defender.inventory.slots;
  }

  /** Returns the input waiting for the next tick. */
  get pending(): readonly Command[] {
    return this.input.peek();
  }

  /** Returns the recorded commands the next tick will replay, which live input replaces. */
  get upcoming(): readonly Command[] {
    return this.input.peek().length > 0 ? [] : (this.log.get(this.game.ticks + 1) ?? []);
  }

  step(): void {
    this.game.tick();
    this.latest = Math.max(this.latest, this.game.ticks);
  }

  /** Returns a defender script's source that clicks as the current branch does, including its recorded future. */
  scriptSource(): string {
    return scriptSource(this.options, this.log, this.recording?.teammates);
  }

  /** Rebuilds the wave at the given tick, between 0 and the latest tick reached. Unapplied input is dropped. */
  seek(tick: number): void {
    const target = Math.min(Math.max(tick, 0), this.latest);
    this.input.clear();
    this.game = this.build();
    while (this.game.ticks < target) {
      this.game.tick();
    }
  }

  /** Starts the wave over with no history, or with the recording as its future. */
  restart(options: GameOptions, recording: Recording | null = null): void {
    this.options = recording?.options ?? options;
    this.recording = recording;
    this.log.clear();
    recording?.defender.forEach((commands, tick) => this.log.set(tick, commands));
    this.latest = recording?.ticks ?? 0;
    this.input.clear();
    this.game = this.build();
  }

  private build(): Game {
    const game = new Game(this.options, this.controller);
    for (const { start, role, scroller, commands } of this.recording?.teammates ?? []) {
      game.addPlayer(start, role, { takeCommands: (played) => [...(commands.get(played.ticks) ?? [])] }, scroller);
    }
    return game;
  }

  private commandsFor(tick: number): Command[] {
    const live = this.input.takeCommands();
    if (live.length === 0) {
      return [...(this.log.get(tick) ?? [])];
    }
    for (const recorded of [...this.log.keys()].filter((t) => t >= tick)) {
      this.log.delete(recorded);
    }
    this.log.set(tick, live);
    this.latest = tick;
    return live;
  }
}
