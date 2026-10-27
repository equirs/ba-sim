import { DEFENDER_START, EAST_TRAP, HAMMER_SPAWN, LOG_SPAWNS, WEST_TRAP } from "./arena-layout";
import { firstCall, nextCall } from "./calls";
import type { Command, TrapName } from "./commands";
import { InputQueue, type Controller } from "./controller";
import { destroy, drop, finishActivity } from "./defender-actions";
import { GroundItems } from "./ground-items";
import { startInteraction, tryInteract } from "./interactions";
import type { Food } from "./items";
import { arenaMap, arenaRegion } from "./map/arenas";
import type { CollisionMap } from "./map/collision-map";
import { Player } from "./player";
import { Rng } from "./rng";
import type { Tile } from "./tile";
import { Runners } from "./runners/runners";
import { isCallChangeTick, isSpawnTick } from "./schedule";
import { EMOTE_STALL_TICKS } from "./timings";
import { Trap } from "./trap";

export interface GameOptions {
  readonly wave: number;
  readonly seed: number;
  /** Whether the defender wears the Imcando hammer, so they never need to pick one up. */
  readonly hammerEquipped: boolean;
  /** From level 2, runners notice food 5 tiles away instead of 4. */
  readonly defenderLevel: number;
  /** Free movements to force per runner in spawn order, as letters (e.g. "ws" for west then south). */
  readonly runnerMovements: readonly string[];
}

export interface Participant {
  readonly player: Player;
  readonly controller: Controller;
}

export interface GameMessage {
  readonly tick: number;
  readonly text: string;
}

/** The state of one wave, advanced one 600ms game tick at a time. */
export class Game {
  readonly map: CollisionMap;
  /** The game region the arena's tile coordinates are local to. */
  readonly region: number;
  readonly rng: Rng;
  readonly ground = new GroundItems();
  readonly traps: Record<TrapName, Trap> = { east: new Trap("East trap", EAST_TRAP), west: new Trap("West trap", WEST_TRAP) };
  readonly participants: Participant[];
  readonly runners: Runners;
  readonly messages: GameMessage[] = [];
  /** The food the healer calls for the defender. */
  call: Food;
  ticks = 0;

  constructor(
    readonly options: GameOptions,
    controller: Controller = new InputQueue(),
  ) {
    this.map = arenaMap(options.wave);
    this.region = arenaRegion(options.wave);
    this.rng = new Rng(options.seed);
    this.call = firstCall(this.rng);
    const defender = new Player(DEFENDER_START);
    defender.inventory.add("horn");
    this.participants = [{ player: defender, controller }];
    this.runners = new Runners(options.wave);
    this.spawnLogs();
    if (!options.hammerEquipped) {
      this.ground.add({ kind: "hammer", tile: HAMMER_SPAWN, good: false });
    }
  }

  get defender(): Player {
    return this.participants[0]!.player;
  }

  /** Adds a teammate who starts on the tile, e.g. a scripted collector. */
  addPlayer(start: Tile, controller: Controller): Player {
    const player = new Player(start);
    this.participants.push({ player, controller });
    return player;
  }

  message(text: string): void {
    this.messages.push({ tick: this.ticks, text });
  }

  /**
   * Advances one tick. NPCs act first, as on the game server, so they see players' actions a tick late. Then each
   * player applies their commands, operates a target in range, moves, and finally drops and destroys items.
   */
  tick(): void {
    this.ticks++;
    this.runners.tickAll(this);
    if (isCallChangeTick(this.ticks)) {
      this.call = nextCall(this.call, this.rng);
    }
    if (isSpawnTick(this.ticks)) {
      this.spawnLogs();
      this.runners.spawnIfRoom(this);
    }
    this.participants.forEach((participant) => this.tickParticipant(participant));
  }

  private tickParticipant({ player, controller }: Participant): void {
    player.beginTick();
    const commands = controller.takeCommands(this, player);
    if (player.activity?.kind === "repair" && this.ticks >= player.activity.finishesOn) {
      finishActivity(this, player);
    }
    if (player.activity !== null) {
      // a stalled player ignores everything but the run toggle
      commands.filter((command) => command.type === "toggle-run").forEach((command) => this.apply(player, command));
      // a dispenser hands over its items at the end of the tick, so the player can only act on the next one
      if (player.activity.kind === "stock" && this.ticks >= player.activity.finishesOn) {
        finishActivity(this, player);
      }
      return;
    }
    // inventory clicks land after movement, so food dropped while running lands on the tile reached this tick
    const isItemCommand = (command: Command) => command.type === "drop" || command.type === "destroy";
    commands.filter((command) => !isItemCommand(command)).forEach((command) => this.apply(player, command));
    tryInteract(this, player);
    if (player.stallTicks > 0) {
      player.stallTicks--;
    } else {
      player.move(this.map);
    }
    commands.filter(isItemCommand).forEach((command) => this.apply(player, command));
  }

  private apply(player: Player, command: Command): void {
    switch (command.type) {
      case "walk":
        player.interaction = null;
        player.walkTo(this.map, command.target);
        break;
      case "interact":
        startInteraction(this, player, command.target);
        break;
      case "drop":
        drop(this, player, command.slot);
        break;
      case "destroy":
        destroy(player, command.slot);
        break;
      case "emote":
        player.stallTicks = EMOTE_STALL_TICKS;
        break;
      case "toggle-run":
        player.running = !player.running;
        break;
    }
  }

  private spawnLogs(): void {
    for (const spawn of LOG_SPAWNS) {
      if (!this.ground.at(spawn).some((item) => item.kind === "logs")) {
        this.ground.add({ kind: "logs", tile: spawn, good: false });
      }
    }
  }
}
