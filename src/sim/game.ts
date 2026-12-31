import { recordCalls, watchInterfaces } from "./log/wave-events";
import { record, recordMessage, WaveLog } from "./log/wave-log";
import type { ChatChannel } from "./wave/chat";
import { FoodCalls } from "./wave/food-calls";
import type { ItemMachine } from "./commands/item-machines";
import { arenaLayout, EAST_TRAP, HAMMER_SPAWN, WEST_TRAP, type ArenaLayout } from "./arena-layout";
import type { XpGain } from "./combat/xp";
import { waveCalls, type AttackStyle, type WaveCalls } from "./wave/calls";
import { AttackHits } from "./combat/attack-hits";
import { HornCalls } from "./wave/horn-calls";
import { readInput, takePlayerTurn } from "./commands/player-turn";
import { Cannon } from "./cannon/cannon";
import type { TrapName } from "./commands/commands";
import { InputQueue, type Controller } from "./controller";
import { GroundItems } from "./items/ground-items";
import { Healer } from "./penance/healers/healer";
import { Healers } from "./penance/healers/healers";
import { BONES_KIT, BONES_KIT_SLOTS, type EggItem, type Food, type PoisonFood } from "./items/items";
import { arenaMap, arenaRegion } from "./map/arenas";
import type { CollisionMap } from "./map/collision-map";
import { NpcView, ZoneEntries } from "./penance/npc-view";
import { breakInterfaces, breakTeammates, replaceMainModals, runTeammateQueue } from "./player/interfaces";
import { PlayerTurns } from "./player/pid";
import { Player } from "./player/player";
import { Rng } from "./rng";
import type { Tile } from "./tile";
import type { Runner } from "./penance/runners/runner";
import { Runners } from "./penance/runners/runners";
import { WaveSchedule } from "./wave/schedule";
import type { CombatKind } from "./penance/combat-npcs/combat-npc";
import { EggDrops } from "./cannon/egg-drops";
import { addStartingItems } from "./player/starting-items";
import { seatLoadout } from "./player/attacker-loadout";
import type { Shot } from "./combat/shots";
import { combatGroups, type CombatNpcs } from "./penance/combat-npcs/combat-npcs";
import { HeldDeathMessages, type DeathMessage } from "./wave/death-messages";
import { npcsBySpawn } from "./penance/npc-order";
import { tickPenance, turnPenance } from "./penance/penance-turns";
import { walkingSeats } from "./player/lobby-walk";
import type { Seat } from "./player/scroll-order";
import type { StallName } from "./wave/stalls";
import { Trap } from "./wave/trap";
import { holdPoison, landPlayerHits } from "./health/land-hits";
import { REGEN_INTERVAL } from "./health/player-health";
import { healerCounts, runnerCounts } from "./waves";
import type { GameOptions } from "./game-options";

/** The roles a Barbarian Assault team plays. */
export const ROLES = ["defender", "attacker", "healer", "collector"] as const;
export type Role = (typeof ROLES)[number];

export interface Participant {
  readonly player: Player;
  readonly role: Role;
  readonly controller: Controller;
  /** Whether the player's stalls delay the wave's spawns and call changes. */
  readonly scroller: boolean;
  /** The player's name in menus, which stands in for an account's (e.g. "Main Attacker"). */
  readonly name: string;
  /** The player's place on the team, if seated by scroll order. */
  readonly seat?: Seat;
}

export interface GameMessage {
  readonly tick: number;
  /** The game's text, with its color tags (e.g. "<col=ef1020>"). */
  readonly text: string;
  /** The only player who sees the message, if it isn't for everyone. */
  readonly to: Player | null;
  /** The player who said it. Public chat and horn calls show over their head. */
  readonly from?: Player;
  /** The channel a player typed it in. A horn call has none and shows in the caller's own chatbox only. */
  readonly channel?: ChatChannel;
  /** The players in render range of public chat when it was said, whose chatboxes show it. */
  readonly nearby?: readonly Player[];
  /** Whether the game forced it over the player's head (e.g. a preach line), which only that player's chatbox shows. */
  readonly forced?: true;
}

const NO_PENANCE = { cap: 0, total: 0 };

// keep healer, PID, cannon, combat, egg drop, penance hit and regen rolls from shifting each other
const HEALER_RNG_SALT = 0x484c52;
const PID_RNG_SALT = 0x504944;
const CANNON_RNG_SALT = 0x43414e;
const COMBAT_RNG_SALT = 0x434f4d;
const EGG_RNG_SALT = 0x454747;
const ATTACK_RNG_SALT = 0x415452;
const PENANCE_HIT_RNG_SALT = 0x504e48;
const REGEN_RNG_SALT = 0x52474e;

/** The state of one wave, advanced one 600ms game tick at a time. */
export class Game {
  readonly layout: ArenaLayout;
  readonly map: CollisionMap;
  /** The game region the arena's tile coordinates are local to. */
  readonly region: number;
  readonly rng: Rng;
  readonly healerRng: Rng;
  private readonly calls: WaveCalls;
  private readonly turns: PlayerTurns;
  readonly ground = new GroundItems();
  readonly traps: Record<TrapName, Trap> = {
    east: new Trap("East trap", EAST_TRAP),
    west: new Trap("West trap", WEST_TRAP),
  };
  /** The players in scroll order, which ends with the defender. */
  readonly participants: Participant[];
  readonly runners: Runners;
  readonly healers: Healers;
  readonly cannon = new Cannon();
  /** The tick each item machine was last used, whose arm turns down from then (5420). */
  readonly machineUsedOn: Partial<Record<ItemMachine, number>> = {};
  readonly messages: GameMessage[] = [];
  /** Everything that happened, for the logs window. */
  readonly log = new WaveLog();
  /** The players' combat experience by tick, which the client shows as XP drops. */
  readonly xpGains: XpGain[] = [];
  readonly zoneEntries = new ZoneEntries();
  private readonly npcViews = new Map<Player, NpcView<Runner | Healer>>();
  readonly schedule = new WaveSchedule();
  /** Rolls red eggs' splash, apart from other streams so eggs can't change what else happens. */
  readonly cannonRng: Rng;
  /** Moves fighters and rangers, apart from other streams so they can't change what else happens. */
  readonly combatRng: Rng;
  readonly combat: Record<CombatKind, CombatNpcs>;
  /** Rolls egg drops, apart from other streams so they can't change what else happens. */
  readonly eggRng: Rng;
  readonly eggDrops = new EggDrops();
  /** Rolls fighters' and rangers' hits on players, apart from other streams so they can't change what else happens. */
  readonly penanceHitRng: Rng;
  // rolls each player's regen timer as they join
  private readonly regenRng: Rng;
  /** The egg color called for the collector. */
  eggCall: EggItem;
  /** The style called for the attackers. */
  attackCall: AttackStyle;
  #callChangedOn = 0;
  /** The tick each call started, the wave's start first. */
  readonly callStarts: number[] = [0];
  /** The egg each call called for the collector, the wave's first call first. */
  readonly eggCalls: EggItem[] = [];
  /** The players' hits on their way to fighters and rangers. */
  readonly attacks: AttackHits;
  /** The ranged attacks fired, which the views draw. */
  readonly shots: Shot[] = [];
  /** The tick the calls last changed, which the wave's start counts as. */
  get callChangedOn(): number {
    return this.#callChangedOn;
  }

  /** What players told their partners by horn since the call change. */
  readonly horns = new HornCalls();
  private readonly heldDeathMessages = new HeldDeathMessages();
  /** The scroller's latest stall, which may be over. */
  scrollerStall: StallName | null = null;
  /** The food the healer calls for the defender. */
  call: Food;
  readonly foodCalls = new FoodCalls();
  /** The food the defender calls for the healer. */
  poisonCall: PoisonFood;
  /** The first spawn check with every runner and healer dead, which a scroller's stall can push back. */
  waveEndTick: number | null = null;
  /**
   * The seats still walking at the end of the wave's last tick, whose walks carry into the next wave's lobby. A walk
   * that closes the scroller's last interface on that tick counts, but not one from a stall's last frozen tick.
   */
  walkingAtWaveEnd: readonly Seat[] = [];
  /** The tick a player died, which fails the wave. */
  failedOn: number | null = null;
  ticks = 0;

  constructor(
    readonly options: GameOptions,
    controller: Controller = new InputQueue(),
  ) {
    this.layout = arenaLayout(options.wave);
    this.map = arenaMap(options.wave);
    this.region = arenaRegion(options.wave);
    this.rng = new Rng(options.seed);
    this.calls = waveCalls(options.seed, options.forcedCalls);
    this.call = this.calls.defender.next();
    this.poisonCall = this.calls.healer.next();
    this.eggCall = this.calls.collector.next();
    this.eggCalls.push(this.eggCall);
    this.attackCall = this.calls.attacker.next();
    this.attacks = new AttackHits(new Rng(options.seed ^ ATTACK_RNG_SALT));
    this.healerRng = new Rng(options.seed ^ HEALER_RNG_SALT);
    this.cannonRng = new Rng(options.seed ^ CANNON_RNG_SALT);
    this.combatRng = new Rng(options.seed ^ COMBAT_RNG_SALT);
    this.eggRng = new Rng(options.seed ^ EGG_RNG_SALT);
    this.penanceHitRng = new Rng(options.seed ^ PENANCE_HIT_RNG_SALT);
    this.regenRng = new Rng(options.seed ^ REGEN_RNG_SALT);
    this.combat = combatGroups(options.wave, options.spawnCombatNpcs === true);
    this.turns = new PlayerTurns(options.pidOrder ?? "rolled", new Rng(options.seed ^ PID_RNG_SALT));
    // every scroll order lists the defender last
    const defender = this.newPlayer(this.layout.startSlots[4]);
    defender.inventory.add("horn");
    if (options.bonesKit === true) {
      BONES_KIT.forEach((kind) => defender.inventory.put(BONES_KIT_SLOTS[kind], kind));
    }
    this.participants = [
      { player: defender, role: "defender", controller, scroller: false, name: "Defender", seat: "defender" },
    ];
    this.runners = new Runners(options.spawnRunners === false ? NO_PENANCE : runnerCounts(options.wave));
    const healerTotals = healerCounts(options.wave);
    this.healers = new Healers(options.spawnHealers === false ? { ...healerTotals, ...NO_PENANCE } : healerTotals);
    this.ground.restock("logs", this.layout.logSpawns);
    this.ground.add({ kind: "hammer", tile: HAMMER_SPAWN, good: false });
    watchInterfaces(this, this.schedule.interfaces);
    this.announce(`---- Wave: ${options.wave} ----`);
    recordCalls(this);
  }

  /** Whether the wave has a call yet. */
  get callsStarted(): boolean {
    return this.ticks > 0 || this.options.quickStart === false;
  }

  get defender(): Player {
    return this.participants.at(-1)!.player;
  }

  roleOf(player: Player): Role | null {
    return this.participants.find((participant) => participant.player === player)?.role ?? null;
  }

  /**
   * Adds a teammate who starts on the tile, e.g. a scripted collector, named by their role unless given a name. Call it
   * in scroll order, since each teammate goes after the others and before the defender.
   */
  addPlayer(
    start: Tile,
    role: Role,
    controller: Controller,
    {
      scroller = false,
      name = role.charAt(0).toUpperCase() + role.slice(1),
      seat,
    }: { scroller?: boolean; name?: string; seat?: Seat } = {},
  ): Player {
    const player = this.newPlayer(start);
    addStartingItems(player, role, role === "attacker" ? seatLoadout(this.options, scroller) : null);
    if (role === "attacker" && this.options.attackersPotted === true) {
      player.drunkOn.set("divine-super-combat", this.ticks).set("divine-ranging", this.ticks);
    }
    const teammate = { player, role, controller, scroller, name, ...(seat === undefined ? {} : { seat }) };
    this.participants.splice(-1, 0, teammate);
    return player;
  }

  private newPlayer(start: Tile): Player {
    const player = new Player(start, 1 + this.regenRng.nextInt(REGEN_INTERVAL), this.options.pretypedWrongPins);
    watchInterfaces(this, player.interfaces, player);
    return player;
  }

  /** Sends a game message to one player. */
  message(text: string, to: Player): void {
    this.post({ tick: this.ticks, text, to });
  }

  /** Sends a game message to every player. */
  announce(text: string): void {
    this.post({ tick: this.ticks, text, to: null });
  }

  /** Says the text in public chat as the player. */
  say(player: Player, text: string): void {
    this.post({ tick: this.ticks, text, to: null, from: player });
  }

  /** Sends a message to those it names. */
  post(message: GameMessage): void {
    this.messages.push(message);
    recordMessage(this, message);
  }

  /** Queues a break of every player's interface and takes every player out of combat, as every penance death does. */
  penanceDied(): void {
    breakInterfaces(this);
    this.participants.forEach(({ player }) => player.health.leaveCombat());
  }

  /** Sends a penance death message written for the tick it shows on, which is the end of any stall or interface. */
  announceDeaths(text: DeathMessage): void {
    if (this.schedule.holdsChecks(this.ticks)) {
      this.heldDeathMessages.add(text);
    } else {
      this.announce(text(this.ticks));
    }
  }

  /**
   * Advances one tick in the game server's order. Players' input is read first, and inventory clicks such as drops take
   * effect at once, so runners see the food this tick. Stalls start at once too, before the wave's spawns. NPCs act
   * next, so they see players' movement a tick late. Then each player takes their turn in PID order, applying their other
   * commands, operating a target in range, and moving. Hits on players land between the NPCs and the players. The wave's
   * events run at the start of the scroller's turn.
   */
  tick(): void {
    this.ticks++;
    const commands = new Map(this.participants.map((seat) => [seat, readInput(this, seat)]));
    this.cannon.land(this);
    tickPenance(this);
    landPlayerHits(this);
    const turns = this.turns.sorted(this.participants, this.ticks);
    const scroller = turns.find((seat) => seat.scroller) ?? turns[0];
    for (const [i, seat] of turns.entries()) {
      if (seat === scroller) {
        this.runWaveEvents(turns.slice(0, i));
      }
      runTeammateQueue(this, seat);
      takePlayerTurn(this, seat, commands.get(seat)!);
    }
    holdPoison(this);
    this.participants.forEach(({ player }) => player.appearance.endTick(player, this.ticks));
    if (this.waveEndTick === this.ticks) {
      this.walkingAtWaveEnd = walkingSeats(this.participants);
      record(this, "Wave", "ends", "wave");
    }
    turnPenance(this);
    this.updateNpcViews();
  }

  private runWaveEvents(actedFirst: readonly Participant[]): void {
    if (!this.schedule.holdsCannonEvents(this.ticks)) {
      this.cannon.runQueued();
    }
    const { spawn, callChange } = this.schedule.advance(this.ticks);
    // after the queue runs, so a locator orb's close of the last interface shows them this tick
    if (!this.schedule.holdsChecks(this.ticks)) {
      this.heldDeathMessages.release(this.ticks).forEach((text) => this.announce(text));
    }
    replaceMainModals(this);
    if (callChange) {
      this.#callChangedOn = this.ticks;
      breakTeammates(this);
      this.callStarts.push(this.ticks);
      this.foodCalls.change(this.call, this.ticks, actedFirst);
      this.call = this.calls.defender.next();
      this.poisonCall = this.calls.healer.next();
      this.eggCall = this.calls.collector.next();
      this.eggCalls.push(this.eggCall);
      this.attackCall = this.calls.attacker.next();
      this.horns.clear();
      recordCalls(this);
    }
    if (spawn) {
      record(this, "Wave", "checks for spawns", "wave");
      if (this.allPenanceDead() && this.failedOn === null) {
        this.waveEndTick ??= this.ticks;
      }
      this.ground.restock("logs", this.layout.logSpawns);
      this.runners.spawnIfRoom(this);
      this.healers.spawnIfRoom(this);
      this.combat.fighter.spawnIfRoom(this);
      this.combat.ranger.spawnIfRoom(this);
    }
  }

  /** Returns the penance in a player's view, in the order their client lists them. */
  npcOrder(player: Player): readonly (Runner | Healer)[] {
    return this.npcViews.get(player)?.order ?? [];
  }

  private updateNpcViews(): void {
    const npcs = npcsBySpawn(this.runners.list, this.healers.list);
    this.zoneEntries.update(npcs, this.ticks);
    for (const { player } of this.participants) {
      let view = this.npcViews.get(player);
      if (view === undefined) {
        view = new NpcView(this.zoneEntries);
        this.npcViews.set(player, view);
      }
      view.update(npcs, player.position);
    }
  }

  private allPenanceDead(): boolean {
    const { fighter, ranger } = this.combat;
    return [this.runners, this.healers, fighter, ranger].every(({ allDeadTick }) => allDeadTick !== null);
  }
}
