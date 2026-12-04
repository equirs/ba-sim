import type { Command } from "./commands/commands";
import type { Game } from "./game";
import type { Player } from "./player/player";

/** Decides a player's commands each tick, from mouse input or a script. */
export interface Controller {
  /** Returns the commands to apply this tick, in order. */
  takeCommands(game: Game, player: Player): Command[];
}

/** Holds commands from the person playing until the next tick. */
export class InputQueue implements Controller {
  private pending: Command[] = [];

  push(command: Command): void {
    this.pending.push(command);
  }

  /** Returns the commands waiting for the next tick, without taking them. */
  peek(): readonly Command[] {
    return this.pending;
  }

  takeCommands(): Command[] {
    const commands = this.pending;
    this.pending = [];
    return commands;
  }

  clear(): void {
    this.pending = [];
  }
}
