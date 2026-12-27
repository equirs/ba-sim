import type { ChatChannel, EggColor, Role, Slot, Tile, TrapName } from "./game-terms";
import type { ItemKind } from "./items";
import type { CombatKind, CombatNpcView, HealerView, RunnerView } from "./npc-views";

/**
 * A message a player typed, as the reader's chatbox shows it.
 *
 * @category Reading game state
 */
export interface ChatMessageView {
  /** The tick it was sent on. */
  readonly tick: number;
  readonly channel: ChatChannel;
  /** The sender's slot in the scroll order. */
  readonly from: Slot;
  readonly role: Role;
  readonly text: string;
}

/** @category Reading game state */
export interface ItemView {
  readonly kind: ItemKind;
  readonly tile: Tile;
}

/**
 * A player on the team, the script's own included. One out of render distance shows as the player last saw them, with
 * no destination.
 *
 * @category Reading game state
 */
export interface TeammateView {
  readonly slot: Slot;
  readonly role: Role;
  /** The seat's name in the scroll order, e.g. "2nd attacker", or "main healer" in a duo heal. */
  readonly name: string;
  /** The true tile. */
  readonly position: Tile;
  /** The end of the current path, if any. */
  readonly destination: Tile | null;
  /** The tick the player last saw them: this tick while they are in render distance. */
  readonly seenOn: number;
  /** Whether the player is neither walking to operate something nor busy with an activity, e.g. a repair. */
  readonly idle: boolean;
  /** The splats the player took, oldest first. */
  readonly hitsplats: readonly PlayerHitsplatView[];
  /**
   * Exact for the player's own and, for a healer, every teammate's (the BA interface shows them). Other roles get the
   * last health bar they saw, or full health before seeing one.
   */
  readonly hitpoints: number;
  /** Exact for the player's own. A teammate counts as poisoned for 30 ticks after a poison splat seen on them. */
  readonly poisoned: boolean;
  /** Whether combat refuses the player's skillcape emote sent now, as `me.inCombat`. */
  readonly inCombat: boolean;
  /** The tick the player last cast alchemy, which teammates see by its animation. */
  readonly alchedOn: number | null;
}

/**
 * A splat on a player, e.g. the 2 a wrong-style attack recoils a tick after it starts, before its hit lands. Fighters,
 * rangers and wrong eggs splat damage too, and a healer's poison splats green.
 *
 * @category Reading game state
 */
export interface PlayerHitsplatView {
  readonly damage: number;
  readonly landedOn: number;
  readonly poison: boolean;
}

/**
 * The experience of a tick's attacks, as damage, which a hit grants as it is rolled and caps at the target's hitpoints.
 *
 * @category Reading game state
 */
export interface XpDropView {
  readonly tick: number;
  readonly damage: number;
  /** The npc the hits went to, or null when they spread over several (e.g. venator bounces). */
  readonly target: { readonly kind: CombatKind; readonly id: number } | null;
}

/** @category Reading game state */
export interface TrapView {
  readonly charges: number;
  readonly needsRepair: boolean;
}

/**
 * A healer as the player last saw it.
 *
 * @category Reading game state
 */
export interface SeenHealer {
  readonly healer: HealerView;
  readonly seenOn: number;
}

/**
 * A runner as the player last saw it.
 *
 * @category Reading game state
 */
export interface SeenRunner {
  readonly runner: RunnerView;
  readonly seenOn: number;
}

/**
 * What a script sees of the game. Reads return copies. The wave's first tick is 1. The calls aren't here: a player
 * knows only their own call to tell and what their partner tells them (see {@link PlayerApi.heard}). Penance show only
 * within 15 tiles of the player, as the client draws them.
 *
 * @category Reading game state
 */
export interface GameView {
  /**
   * The last tick that finished. Commands sent now apply on the next one.
   *
   * @category Wave and calls
   */
  readonly tick: number;
  /**
   * The time the Ba Minigame wave timer shows, in seconds.
   *
   * @category Wave and calls
   */
  readonly time: number;
  /** @category Wave and calls */
  readonly wave: number;
  /**
   * The tile the wave's healers spawn on, which moves on wave 10.
   *
   * @category Healers
   */
  readonly healerSpawn: Tile;
  /**
   * The runners in the player's view, including dying ones, by spawn order. A runner that left the player's view has
   * their best guess of its spawn order (see {@link RunnerView.idCertain}).
   *
   * @example
   * ```ts
   * const westRunners = d.game.runners.filter((runner) => runner.freeMovements[0] === "west");
   * ```
   *
   * @category Runners
   */
  readonly runners: readonly RunnerView[];
  /**
   * Returns the runner in view that the player takes to have spawned nth, from 1, dying included.
   *
   * @example
   * ```ts
   * yield* d.waitUntil(() => d.game.runner(1)?.dying === true);
   * ```
   *
   * @category Runners
   */
  runner(n: number): RunnerView | undefined;
  /**
   * Returns the runner that spawned nth as the player last saw it, like {@link GameView.lastSeenHealer}.
   *
   * @example
   * ```ts
   * const firstMove = d.game.lastSeenRunner(1)?.runner.freeMovements[0];
   * ```
   *
   * @category Runners
   */
  lastSeenRunner(n: number): SeenRunner | undefined;
  /** @category Runners */
  readonly runnersKilled: number;
  /**
   * How many runners the wave has in all, reserves included.
   *
   * @category Runners
   */
  readonly runnersTotal: number;
  /**
   * How many runners are still to kill, counting ones not spawned yet but not ones dying.
   *
   * @category Runners
   */
  readonly runnersLeft: number;
  /**
   * The penance healers in the player's view, including dying ones, by spawn order. A healer that left the player's
   * view has their best guess of its spawn order (see {@link HealerView.idCertain}).
   *
   * @example
   * ```ts
   * const unpoisoned = d.game.healers.filter((healer) => healer.poisonDamage === 0);
   * ```
   *
   * @category Healers
   */
  readonly healers: readonly HealerView[];
  /**
   * Returns the healer in view that the player takes to have spawned with the id, from 1, dying included.
   *
   * @example
   * ```ts
   * const sixFed = (d.game.healer(1)?.foodsEaten ?? 0) > 0;
   * ```
   *
   * @category Healers
   */
  healer(id: number): HealerView | undefined;
  /**
   * Returns the healer as the player last saw it and the tick they saw it on, e.g. once it walks out of view, or
   * undefined if they never saw it.
   *
   * @example
   * ```ts
   * const lastTile = d.game.lastSeenHealer(3)?.healer.position;
   * ```
   *
   * @category Healers
   */
  lastSeenHealer(id: number): SeenHealer | undefined;
  /**
   * The fighters and rangers in the player's view, including dying ones. One that left the player's view has their best
   * guess of its spawn order (see {@link CombatNpcView.idCertain}).
   *
   * @category Fighters and rangers
   */
  readonly combatNpcs: readonly CombatNpcView[];
  /**
   * How many fighters and rangers are still to spawn, as far as the player can tell. They assume one of each at every
   * spawn check while fewer than the wave's cap are alive, and correct that when they see one they missed.
   *
   * @category Fighters and rangers
   */
  readonly combatNpcsToSpawn: number;
  /**
   * How many fighters and rangers are still to kill, counting ones not spawned yet but not ones dying. Players
   * only know of the deaths they see, until the "All of the Penance Fighters have been killed!" message.
   *
   * @category Fighters and rangers
   */
  readonly combatNpcsLeft: number;
  /**
   * How many healers are still to spawn, as far as the player can tell (see {@link GameView.healersOut}). Leaves out
   * reserves missing from the healer code's header, e.g. a last healer that never comes because a blue zombie's second
   * death counts in its place.
   *
   * @category Healers
   */
  readonly healersToSpawn: number;
  /**
   * How many healers have spawned so far, including dead ones, as far as the player can tell. They count the spawns
   * they see. For the rest, they assume one at each spawn check while fewer than the cap are alive, or when the healer
   * code has a reserve due, unless every healer that could be alive is in view. A teammate's "no 42" corrects a wrong
   * guess.
   *
   * @category Healers
   */
  readonly healersOut: number;
  /**
   * How many runners are still to spawn, escaped ones included.
   *
   * @category Runners
   */
  readonly runnersToSpawn: number;
  /**
   * How many healers have died, as far as the player can tell from the deaths they see and the spawns that need one.
   * Once the called end or the healer code's end comes, all but the healer player count every healer out of view as
   * dead.
   *
   * @category Healers
   */
  readonly healersKilled: number;
  /**
   * Returns how many eggs of the color are loaded, which both launchers share. A shot takes its egg out at once, unless
   * the scroller is stalled. The shooter only sees it go 4 ticks later.
   *
   * @category Arena and items
   */
  eggsLoaded(color: EggColor): number;
  /**
   * The tick after the scroller's latest stall, or null before their first. Others know it only if they saw the stall
   * start or the scroller called its end in friends chat, and get null otherwise.
   *
   * @category Wave and calls
   */
  readonly stallEndsOn: number | null;
  /**
   * The tick of the next spawn check, which also ends the wave once all penance are dead. If the scroller's interfaces
   * hold a check, this stays at the tick it was due.
   *
   * @category Wave and calls
   */
  readonly nextSpawnCheckTick: number;
  /**
   * The tick of the next call change, as the call timer shows it. A stall over the change delays it to the stall's end.
   * Only the scroller knows that at once, and others do once they know the end (see {@link GameView.stallEndsOn}). The
   * change closes the scroller's interfaces, unless the stall still freezes them.
   *
   * @category Wave and calls
   */
  readonly nextCallChangeTick: number;
  /**
   * How many healers the wave has in all, reserves included.
   *
   * @category Healers
   */
  readonly healersTotal: number;
  /**
   * The most healers alive at once in the wave. Reserves wait for one to die, then spawn on the next check.
   *
   * @category Healers
   */
  readonly healersAtOnce: number;
  /**
   * How many fighters the wave has in all, reserves included.
   *
   * @category Fighters and rangers
   */
  readonly fightersTotal: number;
  /**
   * How many rangers the wave has in all, reserves included.
   *
   * @category Fighters and rangers
   */
  readonly rangersTotal: number;
  /** @category Arena and items */
  readonly traps: Record<TrapName, TrapView>;
  /**
   * Returns the items on the tile, oldest first.
   *
   * @example
   * ```ts
   * const trapFood = d.game.groundAt(NORTH_OF_TRAP).filter((item) => item.kind === d.heard).length;
   * ```
   *
   * @category Arena and items
   */
  groundAt(at: Tile): ItemView[];
  /**
   * Returns the player in the slot.
   *
   * @example
   * ```ts
   * const scroller = d.game.player(1).position;
   * ```
   *
   * @category Team
   */
  player(slot: Slot): TeammateView;
  /**
   * Returns the players in the role, in scroll order.
   *
   * @example
   * ```ts
   * const otherAttackers = d.game.players("attacker").filter((player) => player.slot !== d.me.slot);
   * ```
   *
   * @category Team
   */
  players(role: Role): TeammateView[];
  /**
   * Returns whether a player can stand on the tile.
   *
   * @category Arena and items
   */
  isWalkable(at: Tile): boolean;
  /**
   * Returns whether a healer that spawns now would see the tile, so it could target a player there. It's
   * {@link GameView.npcCanSee} from the healer spawn.
   *
   * @example
   * ```ts
   * if (d.game.healerSpawnCanSee(d.me.position)) {
   *   d.note("in sight of the healer spawn");
   * }
   * ```
   *
   * @category Healers
   */
  healerSpawnCanSee(at: Tile): boolean;
  /**
   * Returns whether an NPC on the first tile sees the second, as a healer checks before it targets a player.
   *
   * @example
   * ```ts
   * const seen = d.game.healers.filter(({ position }) => d.game.npcCanSee(position, d.me.position));
   * ```
   *
   * @category Arena and items
   */
  npcCanSee(from: Tile, to: Tile): boolean;
  /**
   * Returns whether walls leave a clear line from the first tile to the second, which a ranged attack from the first
   * needs, as well as range.
   *
   * @example
   * ```ts
   * const npc = d.game.combatNpcs[0];
   * if (npc !== undefined && d.game.lineOfSight(d.me.position, npc.position)) {
   *   d.note("in sight for a bow");
   * }
   * ```
   *
   * @category Arena and items
   */
  lineOfSight(from: Tile, to: Tile): boolean;
  /**
   * Returns whether runners and healers can't step onto the tile, e.g. a cannon platform, which players can walk on.
   *
   * @example
   * ```ts
   * const ahead = tile(40, 33);
   * const healerCanStep = d.game.isWalkable(ahead) && !d.game.blocksPenance(ahead);
   * ```
   *
   * @category Arena and items
   */
  blocksPenance(at: Tile): boolean;
}
