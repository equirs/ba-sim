import type { Command } from "./commands";
import { arenaMap } from "./map/arenas";
import type { CollisionMap } from "./map/collision-map";
import { Player } from "./player";
import { Rng } from "./rng";
import { tile } from "./tile";

export interface GameOptions {
  readonly wave: number;
  readonly seed: number;
}

// the defender's spawn when the scroll lists them last, on waves 1-9
const DEFENDER_START = tile(33, 16);

/** The state of one wave, advanced one 600ms game tick at a time. */
export class Game {
  readonly map: CollisionMap;
  readonly player: Player;
  readonly rng: Rng;
  ticks = 0;
  private queued: Command[] = [];

  constructor(readonly options: GameOptions) {
    this.map = arenaMap(options.wave);
    this.player = new Player(DEFENDER_START);
    this.rng = new Rng(options.seed);
  }

  queue(command: Command): void {
    this.queued.push(command);
  }

  /** Advances one tick, applying the commands queued since the last one before the player moves. */
  tick(): void {
    this.ticks++;
    this.player.beginTick();
    const commands = this.queued;
    this.queued = [];
    commands.forEach((command) => this.apply(command));
    this.player.move(this.map);
  }

  private apply(command: Command): void {
    switch (command.type) {
      case "walk":
        this.player.walkTo(this.map, command.target);
        break;
      case "toggle-run":
        this.player.running = !this.player.running;
        break;
    }
  }
}
