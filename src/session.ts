import { InputQueue } from "./sim/controller";
import { Game, type GameOptions } from "./sim/game";

/** Owns the current game and the input feeding it, so the UI keeps working across restarts. */
export class Session {
  game: Game;
  input: InputQueue;

  constructor(options: GameOptions) {
    this.input = new InputQueue();
    this.game = new Game(options, this.input);
  }

  restart(options: GameOptions): void {
    this.input = new InputQueue();
    this.game = new Game(options, this.input);
  }
}
