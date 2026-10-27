import type { Command } from "./sim/commands";
import { InputQueue, type Controller } from "./sim/controller";
import { Game, type GameOptions } from "./sim/game";

/**
 * Owns the current game and records the defender's commands per tick, so the wave can be rebuilt at any earlier
 * tick by replaying them from the seed. Playing on after a rewind replays the recorded future; new input while
 * rewound replaces it.
 */
export class Timeline {
  game: Game;
  private readonly input = new InputQueue();
  private readonly log = new Map<number, Command[]>();
  /** The latest tick reached on the current branch. */
  private latest = 0;
  private readonly controller: Controller = { takeCommands: (game) => this.commandsFor(game.ticks) };

  constructor(private options: GameOptions) {
    this.game = this.build();
  }

  get latestTick(): number {
    return this.latest;
  }

  push(command: Command): void {
    this.input.push(command);
  }

  /** Returns the input waiting for the next tick. */
  get pending(): readonly Command[] {
    return this.input.peek();
  }

  step(): void {
    this.game.tick();
    this.latest = Math.max(this.latest, this.game.ticks);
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

  restart(options: GameOptions): void {
    this.options = options;
    this.log.clear();
    this.latest = 0;
    this.input.clear();
    this.game = this.build();
  }

  private build(): Game {
    return new Game(this.options, this.controller);
  }

  private commandsFor(tick: number): Command[] {
    const live = this.input.takeCommands();
    if (live.length === 0) {
      return this.log.get(tick) ?? [];
    }
    for (const recorded of [...this.log.keys()].filter((t) => t >= tick)) {
      this.log.delete(recorded);
    }
    this.log.set(tick, live);
    this.latest = tick;
    return live;
  }
}
