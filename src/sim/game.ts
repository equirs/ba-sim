import { DEFENDER_START, EAST_TRAP, HAMMER_SPAWN, LOG_SPAWNS, WEST_TRAP } from "./arena-layout";
import { firstCall, nextCall } from "./calls";
import type { Command, TrapName } from "./commands";
import { InputQueue, type Controller } from "./controller";
import { destroy, drop, finishRepair } from "./defender-actions";
import { GroundItems } from "./ground-items";
import { startInteraction, tryInteract } from "./interactions";
import type { Food } from "./items";
import { arenaMap } from "./map/arenas";
import type { CollisionMap } from "./map/collision-map";
import { Player } from "./player";
import { Rng } from "./rng";
import { isCallChangeTick, isSpawnTick } from "./schedule";
import { EMOTE_STALL_TICKS } from "./timings";
import { Trap } from "./trap";

export interface GameOptions {
  readonly wave: number;
  readonly seed: number;
  /** Whether the defender wears the Imcando hammer, so they never need to pick one up. */
  readonly hammerEquipped: boolean;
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
  readonly rng: Rng;
  readonly ground = new GroundItems();
  readonly traps: Record<TrapName, Trap> = { east: new Trap("East trap", EAST_TRAP), west: new Trap("West trap", WEST_TRAP) };
  readonly participants: Participant[];
  readonly messages: GameMessage[] = [];
  /** The food the healer calls for the defender. */
  call: Food;
  ticks = 0;

  constructor(
    readonly options: GameOptions,
    controller: Controller = new InputQueue(),
  ) {
    this.map = arenaMap(options.wave);
    this.rng = new Rng(options.seed);
    this.call = firstCall(this.rng);
    const defender = new Player(DEFENDER_START);
    defender.inventory.add("horn");
    this.participants = [{ player: defender, controller }];
    this.spawnLogs();
    if (!options.hammerEquipped) {
      this.ground.add({ kind: "hammer", tile: HAMMER_SPAWN, good: false });
    }
  }

  get defender(): Player {
    return this.participants[0]!.player;
  }

  message(text: string): void {
    this.messages.push({ tick: this.ticks, text });
  }

  /** Advances one tick. Each player applies their commands, operates a target in range, then moves. */
  tick(): void {
    this.ticks++;
    if (isCallChangeTick(this.ticks)) {
      this.call = nextCall(this.call, this.rng);
    }
    if (isSpawnTick(this.ticks)) {
      this.spawnLogs();
    }
    this.participants.forEach((participant) => this.tickParticipant(participant));
  }

  private tickParticipant({ player, controller }: Participant): void {
    player.beginTick();
    const commands = controller.takeCommands(this, player);
    if (player.repair !== null && this.ticks >= player.repair.finishesOn) {
      finishRepair(player);
    }
    if (player.repair !== null) {
      // a stalled player ignores everything but the run toggle
      commands.filter((command) => command.type === "toggle-run").forEach((command) => this.apply(player, command));
      return;
    }
    commands.forEach((command) => this.apply(player, command));
    tryInteract(this, player);
    if (player.stallTicks > 0) {
      player.stallTicks--;
    } else {
      player.move(this.map);
    }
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
