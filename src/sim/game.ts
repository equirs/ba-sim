import { applyCommand, applyStall } from "./apply-command";
import { arenaLayout, EAST_TRAP, HAMMER_SPAWN, WEST_TRAP, type ArenaLayout } from "./arena-layout";
import { firstCall, nextCall } from "./calls";
import { Cannon } from "./cannon/cannon";
import type { Command, TrapName } from "./commands";
import { InputQueue, type Controller } from "./controller";
import { finishActivity } from "./defender-actions";
import { GroundItems } from "./ground-items";
import { Healer } from "./healers/healer";
import { tickHealer } from "./healers/healer-ai";
import type { HealerControl } from "./healers/healer-control";
import { Healers } from "./healers/healers";
import { isLostWhileHeld, landsBeforeClicks, tryInteract } from "./interactions";
import { EGG_ITEMS, FOODS, POISON_FOODS, type EggItem, type Food, type ItemKind, type PoisonFood } from "./items";
import { arenaMap, arenaRegion } from "./map/arenas";
import type { CollisionMap } from "./map/collision-map";
import { NpcView, ZoneEntries } from "./npc-view";
import { PlayerTurns, type PidOrder } from "./pid";
import { Player } from "./player";
import { Rng } from "./rng";
import type { Tile } from "./tile";
import type { Runner } from "./runners/runner";
import { tickRunner } from "./runners/runner-ai";
import { Runners } from "./runners/runners";
import { WaveSchedule } from "./schedule";
import { tickCombatNpc } from "./combat-npcs/combat-ai";
import type { CombatKind } from "./combat-npcs/combat-npc";
import { EggDrops } from "./cannon/egg-drops";
import { addStartingItems } from "./starting-items";
import { combatGroups, type CombatNpcs } from "./combat-npcs/combat-npcs";
import { HeldDeathMessages, type DeathMessage } from "./death-messages";
import { npcsBySpawn } from "./npc-order";
import type { StallName } from "./stalls";
import { Trap } from "./trap";
import { healerCounts, runnerCounts } from "./waves";
import { finishDestroy } from "./destroy-confirm";

export interface GameOptions {
  readonly wave: number;
  readonly seed: number;
  /** Whether the defender wears the Imcando hammer, so they never need to pick one up. */
  readonly hammerEquipped: boolean;
  /** From level 2, runners notice food 5 tiles away instead of 4. */
  readonly defenderLevel: number;
  /** Free movements to force per runner in spawn order, as letters (e.g. "ws" for west then south). */
  readonly runnerMovements: readonly string[];
  /** Forced healer choices, for tests. */
  readonly healerControl?: HealerControl;
  /** How PIDs order the players' turns, rolled by default. */
  readonly pidOrder?: PidOrder;
  /** Whether fighters and rangers spawn, which needs an attacker to kill them for the wave to end. */
  readonly spawnCombatNpcs?: boolean;
  /** Whether runners spawn, which they do by default. */
  readonly spawnRunners?: boolean;
  /** Whether healers spawn, which they do by default. */
  readonly spawnHealers?: boolean;
}

/** The roles a Barbarian Assault team plays. */
export const ROLES = ["defender", "attacker", "healer", "collector"] as const;
export type Role = (typeof ROLES)[number];

export interface Participant {
  readonly player: Player;
  readonly role: Role;
  readonly controller: Controller;
  /** Whether the player's stalls delay the wave's spawns and call changes. */
  readonly scroller: boolean;
}

export interface GameMessage {
  readonly tick: number;
  /** The game's text, with its color tags (e.g. "<col=ef1020>"). */
  readonly text: string;
  /** The only player who sees the message, if it isn't for everyone. */
  readonly to: Player | null;
}

const NO_PENANCE = { cap: 0, total: 0 };

// keep healer rolls and poison calls from shifting each other, or the seeded rolls that runners and defender calls use
const POISON_CALL_RNG_SALT = 0x48454c;
const HEALER_RNG_SALT = 0x484c52;
const PID_RNG_SALT = 0x504944;
const CANNON_RNG_SALT = 0x43414e;
const COMBAT_RNG_SALT = 0x434f4d;
const EGG_RNG_SALT = 0x454747;

/** The state of one wave, advanced one 600ms game tick at a time. */
export class Game {
  readonly layout: ArenaLayout;
  readonly map: CollisionMap;
  /** The game region the arena's tile coordinates are local to. */
  readonly region: number;
  readonly rng: Rng;
  readonly healerRng: Rng;
  private readonly poisonCallRng: Rng;
  private readonly turns: PlayerTurns;
  readonly ground = new GroundItems();
  readonly traps: Record<TrapName, Trap> = {
    east: new Trap("East trap", EAST_TRAP),
    west: new Trap("West trap", WEST_TRAP),
  };
  readonly participants: Participant[];
  readonly runners: Runners;
  readonly healers: Healers;
  readonly cannon = new Cannon();
  readonly messages: GameMessage[] = [];
  private readonly zoneEntries = new ZoneEntries();
  private readonly npcViews = new Map<Player, NpcView<Runner | Healer>>();
  readonly schedule = new WaveSchedule();
  /** Rolls red eggs' splash, apart from other streams so eggs can't change what else happens. */
  readonly cannonRng: Rng;
  /** Moves fighters and rangers, apart from other streams so they can't change what else happens. */
  readonly combatRng: Rng;
  readonly combat: Record<CombatKind, CombatNpcs>;
  /** Rolls egg drops and calls, apart from other streams so they can't change what else happens. */
  readonly eggRng: Rng;
  readonly eggDrops = new EggDrops();
  /** The egg color called for the collector. */
  eggCall: EggItem;
  private readonly heldDeathMessages = new HeldDeathMessages();
  /** The scroller's latest stall, which may be over. */
  scrollerStall: StallName | null = null;
  /** The food the healer calls for the defender. */
  call: Food;
  /** The food the defender calls for the healer. */
  poisonCall: PoisonFood;
  /** The first spawn check with every runner and healer dead, which a scroller's stall can push back. */
  waveEndTick: number | null = null;
  ticks = 0;

  constructor(
    readonly options: GameOptions,
    controller: Controller = new InputQueue(),
  ) {
    this.layout = arenaLayout(options.wave);
    this.map = arenaMap(options.wave);
    this.region = arenaRegion(options.wave);
    this.rng = new Rng(options.seed);
    this.call = firstCall(this.rng, FOODS);
    this.healerRng = new Rng(options.seed ^ HEALER_RNG_SALT);
    this.poisonCallRng = new Rng(options.seed ^ POISON_CALL_RNG_SALT);
    this.poisonCall = firstCall(this.poisonCallRng, POISON_FOODS);
    this.cannonRng = new Rng(options.seed ^ CANNON_RNG_SALT);
    this.combatRng = new Rng(options.seed ^ COMBAT_RNG_SALT);
    this.eggRng = new Rng(options.seed ^ EGG_RNG_SALT);
    this.eggCall = firstCall(this.eggRng, EGG_ITEMS);
    this.combat = combatGroups(options.wave, options.spawnCombatNpcs === true);
    this.turns = new PlayerTurns(options.pidOrder ?? "rolled", new Rng(options.seed ^ PID_RNG_SALT));
    // every scroll order lists the defender last
    const defender = new Player(this.layout.startSlots[4]);
    defender.inventory.add("horn");
    this.participants = [{ player: defender, role: "defender", controller, scroller: false }];
    this.runners = new Runners(options.spawnRunners === false ? NO_PENANCE : runnerCounts(options.wave));
    const healerTotals = healerCounts(options.wave);
    this.healers = new Healers(options.spawnHealers === false ? { ...healerTotals, ...NO_PENANCE } : healerTotals);
    this.spawnLogs();
    this.ground.add({ kind: "hammer", tile: HAMMER_SPAWN, good: false });
    this.announce(`---- Wave: ${options.wave} ----`);
  }

  get defender(): Player {
    return this.participants[0]!.player;
  }

  /**
   * Returns the item called for the player's role: poison for a healer, an egg for a collector, or the call for the defender. Other
   * roles get null, since the calls they hear aren't simulated.
   */
  calledFood(player: Player): ItemKind | null {
    const role = this.participants.find((participant) => participant.player === player)?.role;
    if (role === "healer") {
      return this.poisonCall;
    }
    if (role === "collector") {
      return this.eggCall;
    }
    return role === "defender" ? this.call : null;
  }

  /** Adds a teammate who starts on the tile, e.g. a scripted collector. */
  addPlayer(start: Tile, role: Role, controller: Controller, scroller = false): Player {
    const player = new Player(start);
    addStartingItems(player, role);
    this.participants.push({ player, role, controller, scroller });
    return player;
  }

  /** Sends a game message to one player. */
  message(text: string, to: Player): void {
    this.messages.push({ tick: this.ticks, text, to });
  }

  /** Sends a game message to every player. */
  announce(text: string): void {
    this.messages.push({ tick: this.ticks, text, to: null });
  }

  /** Sends a penance death message written for the tick it shows on, which is the end of any stall. */
  announceDeaths(text: DeathMessage): void {
    if (this.schedule.isStalled(this.ticks)) {
      this.heldDeathMessages.add(text);
    } else {
      this.announce(text(this.ticks));
    }
  }

  /**
   * Advances one tick in the game server's order. Players' input is read first, and inventory clicks such as drops take
   * effect at once, so runners see the food this tick. Stalls start at once too, before the wave's spawns. NPCs act
   * next, so they see players' movement a tick late. Then each player takes their turn in PID order, applying their other
   * commands, operating a target in range, and moving. The wave's events run at the start of the scroller's turn.
   */
  tick(): void {
    this.ticks++;
    const commands = new Map(this.participants.map((seat) => [seat, this.readInput(seat)]));
    this.cannon.land(this);
    this.tickNpcs();
    const turns = this.turns.sorted(this.participants, this.ticks);
    const scroller = turns.find((seat) => seat.scroller) ?? turns[0];
    for (const seat of turns) {
      if (seat === scroller) {
        this.runWaveEvents();
      }
      this.tickParticipant(seat.player, commands.get(seat)!);
    }
    this.participants.forEach(({ player }) => player.settleFacing());
    this.updateNpcViews();
  }

  private runWaveEvents(): void {
    if (!this.schedule.holdsCannonEvents(this.ticks)) {
      this.cannon.runQueued(this.ticks);
    }
    if (!this.schedule.isStalled(this.ticks)) {
      this.heldDeathMessages.release(this.ticks).forEach((text) => this.announce(text));
    }
    const { spawn, callChange } = this.schedule.advance(this.ticks);
    if (callChange) {
      this.call = nextCall(this.call, this.rng, FOODS);
      this.poisonCall = nextCall(this.poisonCall, this.poisonCallRng, POISON_FOODS);
      this.eggCall = nextCall(this.eggCall, this.eggRng, EGG_ITEMS);
    }
    if (spawn) {
      if (this.allPenanceDead()) {
        this.waveEndTick ??= this.ticks;
      }
      this.spawnLogs();
      this.runners.spawnIfRoom(this);
      this.healers.spawnIfRoom(this);
      this.combat.fighter.spawnIfRoom(this);
      this.combat.ranger.spawnIfRoom(this);
    }
  }

  /** Returns when an NPC entered its 8x8 zone, as an order across all NPCs. */
  zoneEntryOf(npc: { readonly position: Tile }): number {
    return this.zoneEntries.entryOf(npc);
  }

  /** Returns the penance in a player's view, in the order their client lists them. */
  npcOrder(player: Player): readonly (Runner | Healer)[] {
    return this.npcViews.get(player)?.order ?? [];
  }

  private updateNpcViews(): void {
    const npcs = this.npcsBySpawn();
    this.zoneEntries.update(npcs);
    for (const { player } of this.participants) {
      let view = this.npcViews.get(player);
      if (view === undefined) {
        view = new NpcView(this.zoneEntries);
        this.npcViews.set(player, view);
      }
      view.update(npcs, player.position);
    }
  }

  // NPCs act in index order, which logs show follows spawn order with a spawn check's runner before its healer
  private tickNpcs(): void {
    for (const npc of this.npcsBySpawn()) {
      if (npc instanceof Healer) {
        tickHealer(this, npc);
      } else {
        tickRunner(this, npc);
      }
    }
    this.eggDrops.tickDepartures(this);
    this.runners.removeDeparted(this);
    this.healers.removeDeparted();
    for (const group of Object.values(this.combat)) {
      group.list.forEach((npc) => tickCombatNpc(this, group, npc));
      group.tickDeaths(this);
    }
  }

  private allPenanceDead(): boolean {
    const { fighter, ranger } = this.combat;
    return [this.runners, this.healers, fighter, ranger].every(({ allDeadTick }) => allDeadTick !== null);
  }

  private npcsBySpawn(): (Runner | Healer)[] {
    return npcsBySpawn(this.runners.list, this.healers.list);
  }

  // applies inventory clicks and stalls at once, drops landing where the player stands, and returns the rest for the
  // player's turn
  private readInput({ player, controller, scroller }: Participant): Command[] {
    const commands = controller.takeCommands(this, player);
    finishDestroy(this, player);
    const appliesAtOnce = (command: Command) =>
      ["drop", "destroy", "confirm-destroy", "swap", "stall", "empty-bag"].includes(command.type);
    for (const command of commands.filter(appliesAtOnce)) {
      // a stall freezes the player at once, so later clicks are dropped
      if (this.acceptsInput(player)) {
        if (command.type === "stall") {
          applyStall(this, player, command.stall, scroller);
        } else {
          applyCommand(this, player, command);
        }
      }
    }
    return commands.filter((command) => !appliesAtOnce(command));
  }

  // a repairing or stalled player ignores clicks, through the tick the activity finishes
  private acceptsInput(player: Player): boolean {
    return player.activity === null;
  }

  private tickParticipant(player: Player, commands: readonly Command[]): void {
    player.beginTick();
    if (player.activity === null && player.stallTicks === 0 && landsBeforeClicks(this, player)) {
      const pending = player.interaction;
      tryInteract(this, player);
      if (player.interaction !== pending) {
        player.heldOn = this.ticks;
      }
    }
    player.arriving = false;
    if (player.activity !== null) {
      // a busy player ignores everything but the run toggle
      commands
        .filter((command) => command.type === "toggle-run")
        .forEach((command) => applyCommand(this, player, command));
      if (this.ticks >= player.activity.finishesOn) {
        finishActivity(this, player);
      }
      return;
    }
    const lost = (command: Command) =>
      player.heldOn === this.ticks && command.type === "interact" && isLostWhileHeld(command.target);
    commands.filter((command) => !lost(command)).forEach((command) => applyCommand(this, player, command));
    if (player.holdForStall()) {
      return;
    }
    tryInteract(this, player);
    if (player.heldOn !== this.ticks) {
      player.move(this.map);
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
