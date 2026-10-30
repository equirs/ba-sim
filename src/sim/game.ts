import { arenaLayout, EAST_TRAP, HAMMER_SPAWN, WEST_TRAP, type ArenaLayout } from "./arena-layout";
import { firstCall, nextCall } from "./calls";
import type { Command, TrapName } from "./commands";
import { InputQueue, type Controller } from "./controller";
import { destroy, drop, finishRepair } from "./defender-actions";
import { GroundItems } from "./ground-items";
import { startInteraction, tryInteract } from "./interactions";
import type { Food } from "./items";
import { arenaMap, arenaRegion } from "./map/arenas";
import type { CollisionMap } from "./map/collision-map";
import { NpcView } from "./npc-view";
import { Player } from "./player";
import { Rng } from "./rng";
import type { Tile } from "./tile";
import type { Runner } from "./runners/runner";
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
  /** The tick the calls first change, when a teammate's stall extends the first call (e.g. the main's skillcape emote). */
  readonly firstCallChange?: number;
}

/** The roles a Barbarian Assault team plays. */
export const ROLES = ["defender", "attacker", "healer", "collector"] as const;
export type Role = (typeof ROLES)[number];

export interface Participant {
  readonly player: Player;
  readonly role: Role;
  readonly controller: Controller;
}

export interface GameMessage {
  readonly tick: number;
  readonly text: string;
}

/** The state of one wave, advanced one 600ms game tick at a time. */
export class Game {
  readonly layout: ArenaLayout;
  readonly map: CollisionMap;
  /** The game region the arena's tile coordinates are local to. */
  readonly region: number;
  readonly rng: Rng;
  readonly ground = new GroundItems();
  readonly traps: Record<TrapName, Trap> = { east: new Trap("East trap", EAST_TRAP), west: new Trap("West trap", WEST_TRAP) };
  readonly participants: Participant[];
  readonly runners: Runners;
  readonly messages: GameMessage[] = [];
  /** The runners in the defender's view, in the order their client draws them. */
  readonly defenderView = new NpcView<Runner>();
  /** The food the healer calls for the defender. */
  call: Food;
  ticks = 0;

  constructor(
    readonly options: GameOptions,
    controller: Controller = new InputQueue(),
  ) {
    this.layout = arenaLayout(options.wave);
    this.map = arenaMap(options.wave);
    this.region = arenaRegion(options.wave);
    this.rng = new Rng(options.seed);
    this.call = firstCall(this.rng);
    const defender = new Player(this.layout.defenderStart);
    defender.inventory.add("horn");
    this.participants = [{ player: defender, role: "defender", controller }];
    this.runners = new Runners(options.wave);
    this.spawnLogs();
    this.ground.add({ kind: "hammer", tile: HAMMER_SPAWN, good: false });
  }

  get defender(): Player {
    return this.participants[0]!.player;
  }

  /** Adds a teammate who starts on the tile, e.g. a scripted collector. */
  addPlayer(start: Tile, role: Role, controller: Controller): Player {
    const player = new Player(start);
    this.participants.push({ player, role, controller });
    return player;
  }

  message(text: string): void {
    this.messages.push({ tick: this.ticks, text });
  }

  /**
   * Advances one tick in the game server's order. Players' input is read first, and inventory clicks such as drops take
   * effect at once, so runners see the food this tick. NPCs act next, so they see players' movement a tick late. Then
   * each player applies their other commands, operates a target in range, and moves.
   */
  tick(): void {
    this.ticks++;
    const input = this.participants.map((participant) => ({ participant, commands: this.readInput(participant) }));
    this.runners.tickAll(this);
    if (isCallChangeTick(this.ticks, this.options.firstCallChange)) {
      this.call = nextCall(this.call, this.rng);
    }
    if (isSpawnTick(this.ticks)) {
      this.spawnLogs();
      this.runners.spawnIfRoom(this);
    }
    input.forEach(({ participant, commands }) => this.tickParticipant(participant.player, commands));
    this.participants.forEach(({ player }) => player.settleFacing());
    this.defenderView.update(this.runners.list, this.defender.position);
  }

  // applies inventory clicks at once, landing where the player stands, and returns the rest for the player's turn
  private readInput({ player, controller }: Participant): Command[] {
    const commands = controller.takeCommands(this, player);
    const isInventoryClick = (command: Command) => ["drop", "destroy", "swap"].includes(command.type);
    if (this.acceptsInput(player)) {
      commands.filter(isInventoryClick).forEach((command) => this.apply(player, command));
    }
    return commands.filter((command) => !isInventoryClick(command));
  }

  // a repairing player ignores clicks, through the tick the repair finishes
  private acceptsInput(player: Player): boolean {
    return player.activity === null;
  }

  private tickParticipant(player: Player, commands: readonly Command[]): void {
    player.beginTick();
    if (player.activity !== null) {
      // a repairing player ignores everything but the run toggle
      commands.filter((command) => command.type === "toggle-run").forEach((command) => this.apply(player, command));
      if (this.ticks >= player.activity.finishesOn) {
        finishRepair(player);
      }
      return;
    }
    commands.forEach((command) => this.apply(player, command));
    if (player.holdForStall()) {
      return;
    }
    tryInteract(this, player);
    player.move(this.map);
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
      case "swap":
        player.inventory.swap(command.from, command.to);
        break;
      case "emote":
        player.stallTicks = EMOTE_STALL_TICKS;
        player.animation = { kind: "emote", tick: this.ticks };
        break;
      case "toggle-run":
        player.running = !player.running;
        break;
    }
  }

  private spawnLogs(): void {
    for (const spawn of this.layout.logSpawns) {
      if (!this.ground.at(spawn).some((item) => item.kind === "logs")) {
        this.ground.add({ kind: "logs", tile: spawn, good: false });
      }
    }
  }
}
