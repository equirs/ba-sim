// The types of the "ba-sim" module that scripts import, whose docs script authors see. The sim's own classes implement
// them.

import type { Command, NpcSpell, PrayerName, RockOption } from "./commands";
import type { CombatKind, CombatNpcView, HealerView, RunnerView } from "./npc-views";
import type { TutorialOptions, TutorialSlide } from "./tutorials";
import type { EggItem, Food, HealerStock, ItemKind, PoisonFood, StallName, WeaponKind } from "./items";

export * from "./npc-views";
export * from "./items";
export * from "./commands";
export * from "./tutorials";

/** A tile in region-local coordinates, with y increasing to the north. */
export interface Tile {
  readonly x: number;
  readonly y: number;
}

export type Role = "defender" | "attacker" | "healer" | "collector";

/** A place in the scroll order, from the scroller in slot 1 to the defender in slot 5. */
export type Slot = 1 | 2 | 3 | 4 | 5;

/** A team format, e.g. "DuoAtt" for two attackers. */
export type Format = "DuoAtt" | "4Man" | "DuoHeal";

export type EggColor = "red" | "green" | "blue";
/** The kind of penance a shot aims at. */
export type EggAim = "runner" | "healer" | "fighter" | "ranger";

/** The style an attacker is called, which the collector tells them. */
export type AttackStyle = "accurate" | "aggressive" | "defensive" | "controlled";

/** A call a horn tells a partner: the attacker's egg, the collector's style, the healer's food or the defender's poison. */
export type HornCall = "red-egg" | "green-egg" | "blue-egg" | AttackStyle | Food | PoisonFood;

/** A channel a player types in. Public chat reaches players in render range, and the team shares one friends chat. */
export type ChatChannel = "public" | "friends";

/** A message a player typed, as the reader's chatbox shows it. */
export interface ChatMessageView {
  /** The tick it was sent on. */
  readonly tick: number;
  readonly channel: ChatChannel;
  /** The sender's slot in the scroll order. */
  readonly from: Slot;
  readonly role: Role;
  readonly text: string;
}

/** A direction a runner can move freely in, away from the trail. */
export type Direction = "south" | "west" | "east";

export type TrapName = "east" | "west";

export interface ItemView {
  readonly kind: ItemKind;
  readonly tile: Tile;
}

/**
 * A player on the team, the script's own included. One out of render distance shows as the player last saw them, with no
 * destination.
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
  /** Whether combat refuses the player's skillcape emote or other peaceful stall sent now, as `me.inCombat`. */
  readonly inCombat: boolean;
  /** The tick the player last cast alchemy, which teammates see by its animation. */
  readonly alchedOn: number | null;
}

/**
 * A splat on a player, e.g. the 2 a wrong-style attack recoils a tick after it starts, before its hit lands. Fighters,
 * rangers and wrong eggs splat damage too, and a healer's poison splats green.
 */
export interface PlayerHitsplatView {
  readonly damage: number;
  readonly landedOn: number;
  readonly poison: boolean;
}

/** The experience of a tick's attacks, as damage, which a hit grants as it is rolled and caps at the target's hitpoints. */
export interface XpDropView {
  readonly tick: number;
  readonly damage: number;
  /** The npc the hits went to, or null when they spread over several (e.g. venator bounces). */
  readonly target: { readonly kind: CombatKind; readonly id: number } | null;
}

export interface TrapView {
  readonly charges: number;
  readonly needsRepair: boolean;
}

/** A healer as the player last saw it. */
export interface SeenHealer {
  readonly healer: HealerView;
  readonly seenOn: number;
}

/** A runner as the player last saw it. */
export interface SeenRunner {
  readonly runner: RunnerView;
  readonly seenOn: number;
}

/**
 * What a script sees of the game. Reads return copies. The wave's first tick is 1. The calls aren't here: a player
 * knows only their own call to tell and what their partner tells them (see {@link PlayerApi.heard}). Penance show only
 * within 15 tiles of the player, as the client draws them.
 */
export interface GameView {
  /** The last tick that finished. Commands sent now apply on the next one. */
  readonly tick: number;
  /** The time the Ba Minigame wave timer shows, in seconds. */
  readonly time: number;
  readonly wave: number;
  /** The tile the wave's healers spawn on, which moves on wave 10. */
  readonly healerSpawn: Tile;
  /**
   * The runners in the arena, in spawn order.
   *
   * @example
   * ```ts
   * const westRunners = d.game.runners.filter((runner) => runner.freeMovements[0] === "west");
   * ```
   */
  readonly runners: readonly RunnerView[];
  /**
   * Returns the runner that spawned nth, from 1, even after it has left the arena.
   *
   * @example
   * ```ts
   * yield* d.waitUntil(() => d.game.runner(1)?.dying === true);
   * ```
   */
  runner(n: number): RunnerView | undefined;
  /**
   * Returns the runner that spawned nth as the player last saw it, like {@link GameView.lastSeenHealer}.
   *
   * @example
   * ```ts
   * const firstMove = d.game.lastSeenRunner(1)?.runner.freeMovements[0];
   * ```
   */
  lastSeenRunner(n: number): SeenRunner | undefined;
  readonly runnersKilled: number;
  /** How many runners the wave has in all, reserves included. */
  readonly runnersTotal: number;
  /** How many runners are still to kill, counting ones not spawned yet but not ones dying. */
  readonly runnersLeft: number;
  /**
   * The penance healers in the arena, in spawn order, including dying ones.
   *
   * @example
   * ```ts
   * const unpoisoned = d.game.healers.filter((healer) => healer.poisonDamage === 0);
   * ```
   */
  readonly healers: readonly HealerView[];
  /**
   * Returns the healer in view that spawned with the id, from 1, dying included.
   *
   * @example
   * ```ts
   * const sixFed = (d.game.healer(1)?.foodsEaten ?? 0) > 0;
   * ```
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
   */
  lastSeenHealer(id: number): SeenHealer | undefined;
  /** The fighters and rangers on the floor, dying ones included. */
  readonly combatNpcs: readonly CombatNpcView[];
  /**
   * How many fighters and rangers are still to spawn, as players work it out. One of each comes at each spawn check
   * while fewer than the wave's cap are alive, and sightings fill in missed ones.
   */
  readonly combatNpcsToSpawn: number;
  /**
   * How many fighters and rangers are still to kill, counting ones not spawned yet and dying ones. Players count only the
   * deaths they see, until the "All of the Penance Fighters have been killed!" message for the group.
   */
  readonly combatNpcsLeft: number;
  /**
   * How many healers are still to spawn, as the player knows it (see {@link GameView.healersOut}). Reserves missing from
   * the healer code's header don't count, e.g. a last healer that a blue zombie's second death stands in for.
   */
  readonly healersToSpawn: number;
  /**
   * How many healers have spawned so far, dead ones included, as the player knows it. A spawn shows when the healer spawn
   * is in view. Otherwise one comes at each spawn check while fewer than the cap are alive as far as the player knows,
   * or when the healer code's header has a reserve due (e.g. "(36 42)"), unless every healer that could live is in view.
   * A teammate's "no 42" says the reserve planned then isn't out, and healers in view fill in spawns missed.
   */
  readonly healersOut: number;
  /** How many runners are still to spawn, escaped ones included. */
  readonly runnersToSpawn: number;
  /**
   * How many healers have died, as far as the player can tell. It counts deaths seen and those the spawns imply. For
   * all but the healer player, every healer out of view counts once the called or code end comes.
   */
  readonly healersKilled: number;
  /**
   * The eggs of a color both launchers share. A shot takes its egg out at once, unless the scroller is stalled, but the
   * shooter sees it go 4 ticks later.
   */
  eggsLoaded(color: EggColor): number;
  /**
   * The tick after the scroller's latest stall, or null before their first. Others know it only if they saw the stall
   * start or the scroller called its end in friends chat, and get null otherwise.
   */
  readonly stallEndsOn: number | null;
  /**
   * The tick of the next spawn check, which also ends the wave once every penance is dead. A check the scroller's
   * interfaces hold stays at the tick it came due.
   */
  readonly nextSpawnCheck: number;
  /**
   * The tick of the next call change, as the call timer shows it. A stall over it delays it to the stall's end, which
   * players other than the scroller only see once they know that end (see `stallEndsOn`). It clears the scroller's
   * interfaces unless the stall's freeze still holds them.
   */
  readonly nextCallChange: number;
  /** How many healers the wave has in all, reserves included. */
  readonly healersTotal: number;
  readonly traps: Record<TrapName, TrapView>;
  /**
   * Returns the items on the tile, oldest first.
   *
   * @example
   * ```ts
   * const trapFood = d.game.groundAt(NORTH_OF_TRAP).filter((item) => item.kind === d.heard).length;
   * ```
   */
  groundAt(at: Tile): ItemView[];
  /**
   * Returns the player in the slot.
   *
   * @example
   * ```ts
   * const scroller = d.game.player(1).position;
   * ```
   */
  player(slot: Slot): TeammateView;
  /**
   * Returns the players in the role, in scroll order.
   *
   * @example
   * ```ts
   * const otherAttackers = d.game.players("attacker").filter((player) => player.slot !== d.me.slot);
   * ```
   */
  players(role: Role): TeammateView[];
  /** Returns whether a player can stand on the tile. */
  isWalkable(at: Tile): boolean;
  /**
   * Returns whether a healer spawning now would see the tile. Temporary, until healers make their own sight checks.
   *
   * @example
   * ```ts
   * if (d.game.healerSpawnCanSee(d.me.position)) {
   *   d.note("in sight of the healer spawn");
   * }
   * ```
   */
  healerSpawnCanSee(at: Tile): boolean;
  /**
   * Returns whether an NPC on the first tile sees the second, as a healer checks before it targets a player.
   *
   * @example
   * ```ts
   * const seen = d.game.healers.filter(({ position }) => d.game.npcCanSee(position, d.me.position));
   * ```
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
   */
  blocksPenance(at: Tile): boolean;
}

/** What a script sees of its own player. */
export interface PlayerView {
  readonly slot: Slot;
  /** The eggs in a collector's collection bag. */
  readonly bagEggs: number;
  /** The true tile. */
  readonly position: Tile;
  /** The end of the current path, if any. */
  readonly destination: Tile | null;
  /** Whether the player has an egg launcher's menu open. */
  readonly launcherOpen: boolean;
  /** Whether the player has a destroy confirm open. */
  readonly destroyConfirmOpen: boolean;
  /**
   * How many interfaces the scroller has up, open and queued, which take a close each (e.g. Escape) to clear. Always 0
   * for the other players.
   */
  readonly interfacesUp: number;
  /** Whether the player is neither walking to operate something nor busy with an activity, e.g. a repair. */
  readonly idle: boolean;
  /**
   * Whether the clicked action lands on the next tick, e.g. a stock on arrival or food beside a healer. A walk or action
   * sent now is lost, so wait a tick first.
   */
  readonly landing: boolean;
  /** The inventory's 28 slots, empty ones null. */
  readonly inventory: (ItemKind | null)[];
  /** The worn weapon, if any. */
  readonly weapon: WeaponKind | null;
  /** The special attack energy, in percent. */
  readonly specEnergy: number;
  /** Whether the spec bar is lit, so the next attack specs. */
  readonly specArmed: boolean;
  /** The first tick the next attack can start on, 0 before any attack. */
  readonly attackReadyOn: number;
  /** The splats the player took, oldest first, e.g. the recoil of a wrong-style attack. */
  readonly hitsplats: readonly PlayerHitsplatView[];
  readonly hitpoints: number;
  /** Whether a penance healer's poison is still hitting the player. */
  readonly poisoned: boolean;
  /**
   * Whether combat refuses a skillcape emote, the Uri transform, the commorb or a pet rock stall sent now. It does for
   * 8 ticks after a fighter's or ranger's hit or a wrong-style recoil, unless a penance died since.
   *
   * @example
   * ```ts
   * yield* d.waitUntil(() => !d.me.inCombat);
   * yield* d.stall("strength-cape");
   * ```
   */
  readonly inCombat: boolean;
  /** The player's XP drops, oldest first. A drop equal to the target's hitpoints means the hit kills it. */
  readonly xpDrops: readonly XpDropView[];
  /**
   * @example
   * ```ts
   * if (d.me.count(yield* d.hearCall()) < 2) {
   *   yield* d.stock();
   * }
   * ```
   */
  count(kind: ItemKind): number;
  /** Returns whether the player wears the item. */
  wears(kind: ItemKind): boolean;
  /** The stall the worn cape's emote starts, or null without a cape that has one. */
  readonly capeStall: StallName | null;
  /**
   * Returns whether the player has what the stall needs. The Uri transform needs no item, and a wrong PIN stall needs
   * no more wrong PINs yet than come before it.
   *
   * @example
   * ```ts
   * if (d.me.canStall("herblore-cape")) {
   *   yield* d.stall("herblore-cape");
   * }
   * ```
   */
  canStall(name: StallName): boolean;
  /** Returns the combat tab button picked for the weapon, which it starts on when wielded, from 0 at the top left. */
  styleFor(weapon: WeaponKind | null): number;
  /**
   * Returns the chance the weapon's spec alone kills a full-health fighter or ranger of the wave, answering the call.
   * It counts the gear worn now with the weapon and the `wield` items the player holds put on, and the potion boosts
   * holding now. Claws swing in the style the call needs, and the magic shortbow (i) on Rapid.
   *
   * @example
   * ```ts
   * const melee = ["void-melee-helm", "amulet-of-rancour"] as const;
   * const ranged = ["void-ranger-helm", "necklace-of-rupture", "bullet-arrow"] as const;
   * const claws = d.me.specKillChance("burning-claws", "fighter", "controlled", melee);
   * const msb = d.me.specKillChance("magic-shortbow-i", "fighter", "controlled", ranged);
   * ```
   */
  specKillChance(weapon: KillingSpec, target: CombatKind, call: AttackStyle, wield?: readonly ItemKind[]): number;
}

/** The weapons whose spec can kill a fighter or ranger outright. */
export type KillingSpec = "dragon-claws" | "burning-claws" | "magic-shortbow-i";

/**
 * Builds the commands for single clicks, to send several in one tick with `send`.
 *
 * @example
 * ```ts
 * // drops bad food and walks away in the same tick
 * yield* d.send(...d.clicks.drop(d.badFood), d.clicks.walk(tile(40, 33)));
 * ```
 */
export interface Clicks {
  walk(to: Tile): Command;
  take(at: Tile, item: ItemKind): Command;
  stock(): Command;
  repair(trap?: TrapName): Command;
  /** Returns a Take option on the defender dispenser, which hands out five of the food. */
  takeFood(food: Food): Command;
  stockPoison(): Command;
  /** Returns a Take option on the healer dispenser, which hands out a vial or five of a food. */
  takePoison(item: HealerStock): Command;
  /** Returns a use of the food on the healer with the spawn order. */
  feed(healer: number, food: PoisonFood): Command;
  /** Returns drops of the first `count` items of the kind in the inventory, fewer if it holds fewer. */
  drop(kind: ItemKind, count?: number): Command[];
  /** Returns a click that walks to an egg hopper and loads every egg that fits. */
  loadHopper(at: Tile): Command;
  /**
   * Returns a use of an egg on an egg hopper, which walks there and loads just that egg, e.g. to keep the last red.
   *
   * @example
   * ```ts
   * yield* d.send(d.clicks.loadOneEgg(tile(41, 34), "red-egg"));
   * ```
   */
  loadOneEgg(at: Tile, egg: EggItem): Command;
  /** Returns a click on the collection bag, which moves its eggs into the inventory. */
  emptyBag(): Command;
  /** Returns a click that walks to the attacker item machine and takes arrows. */
  takeArrows(): Command;
  /**
   * Returns an attack on a fighter or ranger, which walks into range and attacks with the worn weapon until it dies.
   *
   * @example
   * ```ts
   * const fighter = d.game.combatNpcs.find((npc) => npc.kind === "fighter" && !npc.dying);
   * if (fighter !== undefined) {
   *   yield* d.send(...d.clicks.wield("dragon-claws"), d.clicks.attack(fighter));
   * }
   * ```
   */
  attack(npc: CombatNpcView): Command;
  /** Returns a wield of the first item of the kind in the inventory, or nothing if it holds none. */
  wield(kind: ItemKind): Command[];
  /** Returns a click on the combat tab button, from 0 at the top left. */
  attackStyle(button: number): Command;
  /**
   * Returns a use of the first item of a kind on the first of another, or nothing if the inventory lacks either.
   *
   * @example
   * ```ts
   * // the jogre bones step: claws on the vambraces, then the tinderbox on the bones 2 ticks later
   * yield* d.send(...d.clicks.use("kebbit-claws", "black-dhide-vambraces"));
   * yield* d.wait();
   * yield* d.send(...d.clicks.use("tinderbox", "jogre-bones"));
   * ```
   */
  use(item: ItemKind, on: ItemKind): Command[];
  /**
   * Returns a read of the first forcing item of the kind, or nothing if the inventory holds none. See {@link Command}.
   *
   * @example
   * ```ts
   * // the note's second queues as the tablet closes the note, and the tablet's queues as its own second read closes it
   * yield* d.send(...d.clicks.read("scrawled-note"), ...d.clicks.read("stone-tablet"), ...d.clicks.read("stone-tablet"));
   * ```
   */
  read(item: ItemKind): Command[];
  /** Returns a Feel of the first item of the kind, a locator orb, or nothing if the inventory holds none. See {@link Command}. */
  feel(item: ItemKind): Command[];
  /**
   * Returns a Drink of the first item of the kind (a potion dose or the shrink-me-quick), or nothing if the inventory
   * holds none. See {@link Command}.
   */
  drink(item: ItemKind): Command[];
  /** Returns a Study of the first item of the kind, Nuff's certificate, or nothing if the inventory holds none. */
  study(item: ItemKind): Command[];
  /** Returns a Preach of the first item of the kind, the Book of Egg, or nothing if the inventory holds none. */
  preach(item: ItemKind): Command[];
  /** Returns a Scan of the first item of the kind, the commorb v2, or nothing if the inventory holds none. */
  scan(item: ItemKind): Command[];
  /**
   * Returns the Skill Cape emote, which stalls with the worn skillcape's emote. See {@link Command}.
   *
   * @example
   * ```ts
   * yield* d.send(...d.clicks.wield("herblore-cape"), d.clicks.capeEmote());
   * ```
   */
  capeEmote(): Command;
  /** Returns Escape, which closes the open interface. See {@link Command}. */
  closeInterface(): Command;
  /**
   * Returns a click on what the player walks to operate, or nothing. Inventory clicks such as drops, destroys, wields and
   * horn calls drop it but keep the path, so this goes after them to carry on.
   *
   * @example
   * ```ts
   * // drops a food on the way to the logs without losing the logs' click
   * yield* d.send(...d.clicks.drop("tofu", 1), ...d.clicks.again());
   * ```
   */
  again(): Command[];
  /** Returns a click on the spec bar, which lights or unlights it. */
  toggleSpec(): Command;
  /** Returns a click that walks to the collector converter and converts the eggs held. */
  convertEggs(): Command;
  /**
   * Returns a click that casts the spell at the NPC, which walks into range if needed. It fails for want of runes, but
   * makes the NPC the last one the player interacted with. While the player stands under it and paths from another
   * interact click (a red click), it can't path, e.g. to keep a lured healer from poisoning them.
   *
   * @example
   * ```ts
   * yield* d.send(d.clicks.cast({ kind: "healer", id: 5 }));
   * yield* d.send(d.clicks.take(tile(46, 36), "red-egg"));
   * ```
   */
  cast(npc: { readonly kind: "healer" | "runner" | CombatKind; readonly id: number }, spell?: NpcSpell): Command;
  /**
   * Returns a click on an op of the scenery whose south-west corner is on the tile, which walks beside it. It only shows
   * a message so far.
   *
   * @example
   * ```ts
   * // a 2x2 lava crater in wave 10
   * yield* d.send(d.clicks.scenery(tile(45, 40), "Dunk"));
   * ```
   */
  scenery(at: Tile, op: string): Command;
  /** Returns a click that walks to an egg launcher and opens its menu. */
  openLauncher(at: Tile): Command;
  /** Returns a click on the launcher's menu, which fires at the nearest of that kind and stalls for the egg's flight. */
  fire(egg: EggColor, at: EggAim): Command;
  /** Returns a click on the launcher menu's close button. */
  closeLauncher(): Command;
  /** Returns a click on Yes, or No, on the open destroy confirm. */
  confirmDestroy(yes?: boolean): Command;
  /** Returns the zombie hand emote, which stalls movement. */
  emote(): Command;
  /** Returns a click on the Uri transform emote, a stall that needs no item. */
  uriTransform(): Command;
  /** Returns an Interact on the first item of the kind, the pet rock, or nothing if the inventory holds none. */
  petRock(item: ItemKind): Command[];
  /** Returns a click on an option of the pet rock's open options menu. See {@link Command}. */
  rockOption(option: RockOption): Command;
  /** Returns a click on the open chat line's continue, which starts the pet rock's Fetch or Stay. */
  continueChat(): Command;
  /** Returns a click on the Account Management tab's Bond Pouch button, which opens the bank PIN pad. */
  bondPouch(): Command;
  /** Returns the PIN the bank PIN pad sends once its 4 digits are clicked. See {@link Command}. */
  enterPin(pin: string): Command;
  toggleRun(): Command;
  /** Returns a click on the prayer, whose message box can hold the wave. See {@link Command}. */
  prayer(name: PrayerName): Command;
  /**
   * Returns the click with ctrl held, if it walks or interacts. See {@link Command}.
   *
   * @example
   * ```ts
   * // walks there with run on
   * yield* d.send(d.clicks.ctrl(d.clicks.walk(tile(40, 33))));
   * ```
   */
  ctrl(click: Command): Command;
  /** Returns a horn call telling the partner the call, which is all the horn does. See {@link PlayerApi.keepCalling}. */
  tell(call: HornCall): Command;
  /** Returns a typed message, sent to friends chat unless another channel is given. */
  chat(text: string, channel?: ChatChannel): Command;
}

/**
 * A script's progress. Each `yield` sends commands, as clicks during the tick that just ended, and resumes after the
 * next tick, once they have applied. Pass steps on with `yield*`, e.g. `yield* d.walkTo(tile(30, 30))`.
 *
 * @example
 * ```ts
 * function* stockAndLeave(d: DefenderApi): ScriptSteps {
 *   yield* d.stock();
 *   yield* d.walkTo(EAST_OF_TRAP);
 * }
 * ```
 */
export type ScriptSteps<Result = void> = Generator<readonly Command[], Result, void>;

/** What a script can see and do in any role. */
export interface PlayerApi {
  readonly game: GameView;
  readonly me: PlayerView;
  readonly clicks: Clicks;
  /** The last tick that finished. */
  readonly tick: number;
  /** The time the Ba Minigame wave timer shows, in seconds. */
  readonly time: number;
  /**
   * The call the partner told by horn since the call change, or null until they tell it. It's an attack style for an
   * attacker, an egg for a collector, poison for a healer and food for a defender. A defender also reads the healer's
   * food letter in friends chat (e.g. "T"), which a healer without a horn types.
   */
  readonly heard: HornCall | null;
  /** The call the role tells its partner, which its interface shows, or null before the first call. */
  readonly toTell: HornCall | null;
  /**
   * Waits until a call is heard and returns it.
   *
   * @example
   * ```ts
   * const food = yield* d.hearCall();
   * yield* d.drop(3, food);
   * ```
   */
  hearCall(): ScriptSteps<HornCall>;
  /** The typed messages the player's chatbox shows, oldest first: friends chat, and public chat from players in range. */
  readonly chatMessages: readonly ChatMessageView[];
  /**
   * Tells the partner each call with the role's horn from now on, even after the script ends. Partners otherwise hear
   * nothing, as with a player who never calls. A healer who alched the horn types the call's first letter in friends
   * chat instead (e.g. "t" for tofu, which shows as "T"). Other roles than attackers also type "fe" or "re" once for each
   * fighter or ranger that targets them in view while no attacker is in render distance. The first teammate of the healer
   * to see a reserve of the healer code miss its spawn types it, e.g. "no 42", unless they can see that the healer is in
   * render distance of the spawn. The healer then types when it comes instead, e.g. "48sp", or "no 42" if unsure, for a
   * main who can't see the spawn. A defender types "raa" for each runner that
   * goes far enough south to escape.
   *
   * Calls go out when the role's players make them. The first comes after stocking (healers, and defenders on waves
   * 1-3), after taking arrows (attackers) or right after the first click (collectors). From wave 4 a defender calls
   * before anything else, so its other clicks wait a tick. After a call change, collectors and defenders call at once,
   * healers once they aren't feeding, and attackers on a tick with no click and no attack due. `firstCall: "asap"` makes
   * the first call as soon as the call shows, e.g. an attacker who calls before taking arrows.
   *
   * @example
   * ```ts
   * // first thing in a script's run
   * d.keepCalling();
   * ```
   */
  keepCalling(options?: { readonly firstCall?: "role" | "asap" }): void;
  /**
   * Stops calling until {@link PlayerApi.keepCalling} again, e.g. a collector who picks up an egg on the call change and
   * calls on the way to load it.
   *
   * @example
   * ```ts
   * d.holdCalls();
   * yield* d.waitUntilTime(31.8);
   * d.keepCalling();
   * ```
   */
  holdCalls(): void;
  /**
   * Records that the script reached a point, with the last finished tick, for sweep reports.
   *
   * @example
   * ```ts
   * d.note(`stocked at ${d.time.toFixed(1)}`);
   * ```
   */
  note(label: string): void;
  /**
   * Marks the tile in the game view, like a ground marker, until the script unmarks it or ends. The color is CSS hex,
   * e.g. "#ff4d4d", and yellow by default. Marking a marked tile again changes its label and color.
   *
   * @example
   * ```ts
   * d.mark(HENKE_MAINSTACK, "mainstack", "#ff4d4d");
   * yield* d.walkTo(HENKE_MAINSTACK);
   * d.unmark(HENKE_MAINSTACK);
   * ```
   */
  mark(at: Tile, label?: string, color?: string): void;
  unmark(at: Tile): void;
  /**
   * Shows a tutorial over the game view of whoever plays or watches this seat, in place of any it already shows. The
   * script keeps playing. List the slide in the script info's `tutorials`, so the tutorial browser offers it too, unless
   * it's `simOnly`.
   *
   * @example
   * ```ts
   * const opening = { title: "Opening", body: "Stock before you move." };
   * d.showTutorial(opening, {
   *   ticks: 5,
   *   dim: true,
   *   points: [{ at: { kind: "dispenser" }, label: "Stock here" }],
   * });
   * ```
   */
  showTutorial(slide: TutorialSlide, options?: TutorialOptions): void;
  /**
   * Returns how many ticks the player's current path takes, 0 when standing still.
   *
   * @example
   * ```ts
   * // waits until the player stands still
   * yield* d.waitUntil(() => d.ticksToArrive() === 0);
   * ```
   */
  ticksToArrive(): number;
  /**
   * Returns the tiles the player would stand on at the end of each coming tick if it sent the commands now. Running
   * skips every other tile.
   *
   * @example
   * ```ts
   * const [next] = d.previewLandings(d.clicks.walk(tile(40, 33)));
   * ```
   */
  previewLandings(...commands: Command[]): Tile[];
  /**
   * Returns every tile the player would enter if it sent the commands now, with the ones a run passes through, e.g. to
   * keep a path off a teammate's tile.
   *
   * @example
   * ```ts
   * const crosses = d.previewSteps(d.clicks.walk(tile(40, 33))).some((t) => sameTile(t, tile(45, 35)));
   * ```
   */
  previewSteps(...commands: Command[]): Tile[];
  /**
   * Sends commands and waits one tick, while they apply.
   *
   * @example
   * ```ts
   * yield* d.send(d.clicks.walk(tile(40, 33)), d.clicks.toggleRun());
   * ```
   */
  send(...commands: Command[]): ScriptSteps;
  /**
   * @example
   * ```ts
   * yield* d.wait(2);
   * ```
   */
  wait(ticks?: number): ScriptSteps;
  /**
   * Waits until the condition holds after a tick. Given a limit, gives up after that many ticks and returns whether it
   * held. Without one, a wait of 300 ticks fails the script, so a stuck script shows where it got stuck.
   *
   * @example
   * ```ts
   * yield* d.waitUntil(() => d.game.runnersKilled > 0);
   * // gives up after 50 ticks
   * const repaired = yield* d.waitUntil(() => !d.game.traps.east.needsRepair, 50);
   * if (!repaired) {
   *   d.note("still broken");
   * }
   * ```
   */
  waitUntil(condition: () => boolean, limit?: number): ScriptSteps<boolean>;
  /**
   * Waits until the wave timer shows the time, so a command sent next is a click at that time (e.g. 24.0).
   *
   * @example
   * ```ts
   * yield* d.waitUntilTime(24.0);
   * yield* d.walkTo(EAST_OF_TRAP);
   * ```
   */
  waitUntilTime(seconds: number): ScriptSteps;
  /**
   * Starts walking without waiting, e.g. to drop food on the way.
   *
   * @example
   * ```ts
   * yield* d.startWalking(NORTH_WEST_OF_TRAP);
   * yield* d.dropOnArrival(4);
   * ```
   */
  startWalking(to: Tile): ScriptSteps;
  /**
   * Opens the launcher if needed and fires an egg, then waits out the stall. The egg goes at the nearest of the kind.
   *
   * @example
   * ```ts
   * yield* d.shoot(EAST_LAUNCHER, "red", "healer");
   * ```
   */
  shoot(launcher: Tile, egg: EggColor, at: EggAim): ScriptSteps;
  /**
   * Waits until the player's true tile is the tile, e.g. to drop food that lands a step further along the path. Fails
   * the script after 300 ticks.
   *
   * @example
   * ```ts
   * // drops bad food on a tile along the path
   * yield* d.startWalking(tile(26, 45));
   * yield* d.waitUntilOn(tile(28, 43));
   * yield* d.drop(1, d.badFood);
   * ```
   */
  waitUntilOn(at: Tile): ScriptSteps;
  /**
   * Walks to the tile and waits to arrive, or for the path to end if it can't be reached.
   *
   * @example
   * ```ts
   * yield* d.walkTo(EAST_OF_TRAP);
   * ```
   */
  walkTo(to: Tile): ScriptSteps;
  /**
   * Drops the first `count` items of the kind, `perTick` per tick, and waits for the last to land. Drops the heard food
   * unless given another kind (e.g. `d.drop(1, d.badFood)`). A player walking before the food is heard stops on their
   * tile to wait for it, then walks on with the last drop.
   *
   * @example
   * ```ts
   * yield* d.drop(3);
   * yield* d.drop(1, d.badFood);
   * // five in one tick
   * yield* d.drop(5, yield* d.hearCall(), 5);
   * ```
   */
  drop(count: number, kind?: ItemKind, perTick?: number): ScriptSteps;
  /**
   * Drops items on the destination all at once when the player arrives, the heard food unless given another kind. Given a next tile, walks on in the same tick, as fast players click both while standing there: the drop lands
   * before that tick's movement. A function picks the next tile on arrival, or none by returning null.
   *
   * @example
   * ```ts
   * yield* d.startWalking(NORTH_WEST_OF_TRAP);
   * // trap food, then on to the mainstack in the same tick
   * yield* d.dropOnArrival(4, HENKE_MAINSTACK);
   * // picks the next tile on arrival
   * yield* d.dropOnArrival(3, () => (d.game.runnersKilled > 0 ? EAST_OF_TRAP : null));
   * ```
   */
  dropOnArrival(count: number, thenWalkTo?: Tile | (() => Tile | null) | null, kind?: ItemKind): ScriptSteps;
  /**
   * Drops items and walks on in the same tick, so they land on the player's tile before they move. Without a heard food
   * to drop, the player stops on their tile until they hear one.
   *
   * @example
   * ```ts
   * yield* d.dropAndWalk(1, SOUTH_EAST_OF_TRAP);
   * ```
   */
  dropAndWalk(count: number, to: Tile, kind?: ItemKind): ScriptSteps;
  /**
   * Picks up an item and waits until it is in the inventory.
   *
   * @example
   * ```ts
   * yield* d.take(NEXT_TO_TRAP, yield* d.hearCall());
   * ```
   */
  take(at: Tile, kind: ItemKind): ScriptSteps;
  /**
   * Does the zombie hand emote, which stalls movement.
   *
   * @example
   * ```ts
   * yield* d.emote();
   * ```
   */
  emote(): ScriptSteps;
  /**
   * Types a message, to friends chat unless another channel is given. It goes out with the script's next commands, so
   * it costs no tick.
   *
   * @example
   * ```ts
   * d.chat("s");
   * yield* d.walkTo(tile(40, 33));
   * // waits for the healer's call in friends chat, e.g. "T" for tofu
   * yield* d.waitUntil(() => d.chatMessages.some(({ role, channel }) => role === "healer" && channel === "friends"));
   * ```
   */
  chat(text: string, channel?: ChatChannel): void;
  /**
   * Types the end of the stall a click sent now would start, as `typedTime` writes it, e.g. a main's stall that holds
   * the wave end check. It goes out with the script's next commands, so the stall click should be one of them.
   *
   * @example
   * ```ts
   * d.callStallEnd("cooking-cape");
   * yield* d.stall("cooking-cape");
   * ```
   */
  callStallEnd(name: StallName): void;
  /**
   * Wears the stall's skillcape if it's carried, which takes a tick, or does nothing when it's worn or the stall needs no
   * cape. Mains wear the cape at least a tick ahead of the emote.
   *
   * @example
   * ```ts
   * yield* d.wearForStall("herblore-cape");
   * yield* d.waitUntilTime(30.0);
   * yield* d.stall("herblore-cape");
   * ```
   */
  wearForStall(name: StallName): ScriptSteps;
  /**
   * Starts a stall, e.g. a skillcape emote. A carried item's stall goes through the item: a stall item's option, or the
   * Skill Cape emote, wearing the cape on the same tick if it's still carried. Some take more ticks: a pet rock's
   * option goes a tick after its Interact, and Fetch's and Stay's continue a tick later. A wrong PIN stall enters its
   * PIN 2 ticks after opening the pad, after any wrong PINs before it. The `first` clicks go out on the first tick
   * ahead of the stall's. A scroller who keeps calling types the stall's end in friends chat with the click when the
   * stall will hold a call change (e.g. "31.8"), unless the script typed a time for that tick.
   *
   * @example
   * ```ts
   * yield* d.stall("herblore-cape");
   * // queues the note's and tablet's seconds, which hold the check the stall delays
   * yield* d.stall("herblore-cape", ...d.clicks.read("scrawled-note"), ...d.clicks.read("stone-tablet"));
   * ```
   */
  stall(name: StallName, ...first: Command[]): ScriptSteps;
  /**
   * Starts a stall the team expects, like {@link PlayerApi.stall} but without calling its end: one the healer called
   * for (e.g. a shield or Nuff's) or one the strat always runs. Every teammate knows when it ends.
   *
   * @example
   * ```ts
   * yield* d.expectedStall("shrink");
   * ```
   */
  expectedStall(name: StallName, ...first: Command[]): ScriptSteps;
  /**
   * Waits for runner n's first free movement and returns its direction, or null if it never makes one.
   *
   * @example
   * ```ts
   * if ((yield* d.firstMovementOf(1)) === "west") {
   *   d.note("runner 1 went west");
   * }
   * ```
   */
  firstMovementOf(n: number): ScriptSteps<Direction | null>;
}

/** What a defender script can see and do: the player API, plus food and trap actions. */
export interface DefenderApi extends PlayerApi {
  readonly heard: Food | null;
  readonly toTell: PoisonFood | null;
  hearCall(): ScriptSteps<Food>;
  /** The food that doesn't match the heard call, e.g. for a trail nothing should eat. Throws before a call is heard. */
  readonly badFood: Food;
  /**
   * Stocks up and waits until the food is in the inventory.
   *
   * @example
   * ```ts
   * yield* d.waitUntilTime(0.6);
   * yield* d.stock();
   * ```
   */
  stock(): ScriptSteps;
  /**
   * Repairs the trap and waits until the repair finishes.
   *
   * @example
   * ```ts
   * if (d.game.traps.east.needsRepair) {
   *   yield* d.repair();
   * }
   * ```
   */
  repair(trap?: TrapName): ScriptSteps;
}

/** The API for scripts in the healer role. */
export interface HealerApi extends PlayerApi {
  readonly heard: PoisonFood | null;
  readonly toTell: Food | null;
  hearCall(): ScriptSteps<PoisonFood>;
  /**
   * Stocks up from the healer dispenser and waits until the food is in the inventory.
   *
   * @example
   * ```ts
   * import { healerScript } from "ba-sim";
   *
   * export default healerScript({
   *   id: "my-healer",
   *   name: "My healer",
   *   role: "healer",
   *   waves: [1],
   *   *run(h) {
   *     yield* h.stockPoison();
   *   },
   * });
   * ```
   */
  stockPoison(): ScriptSteps;
  /**
   * Takes a vial or five of a food from the healer dispenser and waits until it is in the inventory.
   *
   * @example
   * ```ts
   * import { healerScript } from "ba-sim";
   *
   * export default healerScript({
   *   id: "my-overstock",
   *   name: "My overstock",
   *   role: "healer",
   *   waves: [6],
   *   *run(h) {
   *     yield* h.takePoison(yield* h.hearCall());
   *     yield* h.stockPoison();
   *   },
   * });
   * ```
   */
  takePoison(item: HealerStock): ScriptSteps;
  /**
   * Uses food on the healer with the spawn order, the called food unless given another, and waits until it is used or
   * the healer dies.
   *
   * @example
   * ```ts
   * import { healerScript } from "ba-sim";
   *
   * export default healerScript({
   *   id: "my-spam",
   *   name: "My spam",
   *   role: "healer",
   *   waves: [1],
   *   *run(h) {
   *     yield* h.stockPoison();
   *     yield* h.waitUntil(() => h.game.healers.length > 0);
   *     yield* h.feed(1);
   *   },
   * });
   * ```
   */
  feed(healer: number, food?: PoisonFood): ScriptSteps;
  /**
   * Casts alchemy on the healer horn with the explorer's ring, for 0 gp, which frees its slot. It applies on the next
   * tick and doesn't stop a walk. It does nothing once the horn is gone.
   *
   * @example
   * ```ts
   * import { healerScript } from "ba-sim";
   *
   * export default healerScript({
   *   id: "my-healer",
   *   name: "My healer",
   *   role: "healer",
   *   waves: [1],
   *   *run(h) {
   *     yield* h.alchHorn();
   *     yield* h.stockPoison();
   *   },
   * });
   * ```
   */
  alchHorn(spell?: "low" | "high"): ScriptSteps;
}

/** A time on the wave timer, in seconds, e.g. a stock click. */
export interface SecondsParam {
  readonly kind: "seconds";
  readonly label: string;
  readonly default: number;
}

export interface TileParam {
  readonly kind: "tile";
  readonly label: string;
  readonly default: Tile;
}

/** An option that is on or off, e.g. a teammate that stays put. */
export interface ToggleParam {
  readonly kind: "toggle";
  readonly label: string;
  readonly default: boolean;
}

export type Param = SecondsParam | TileParam | ToggleParam;
export type Params = Readonly<Record<string, Param>>;
export type ParamValues<P extends Params = Params> = { readonly [K in keyof P]: P[K]["default"] };

interface ScriptInfoBase<P extends Params> {
  /** Names the script in presets, e.g. "w6-60s-def". Keep it when the name changes. */
  readonly id: string;
  readonly name: string;
  readonly waves: readonly number[];
  /** The formats the script is for, e.g. `["DuoAtt"]`. Leave it out for all of them. */
  readonly formats?: readonly Format[];
  /**
   * Values a preset can change, by name, each with a label and a default.
   *
   * @example
   * ```ts
   * import { defenderScript, tile } from "ba-sim";
   *
   * export default defenderScript({
   *   id: "my-defender",
   *   name: "My defender",
   *   role: "defender",
   *   waves: [1],
   *   params: { mainstack: { kind: "tile", label: "Mainstack", default: tile(36, 40) } },
   *   *run(d, { mainstack }) {
   *     yield* d.stock();
   *     yield* d.walkTo(mainstack);
   *     yield* d.drop(3);
   *   },
   * });
   * ```
   */
  readonly params?: P;
  /**
   * The tutorials the script can show, in order, for the tutorial browser.
   *
   * @example
   * ```ts
   * import { defenderScript } from "ba-sim";
   *
   * const OPENING = { title: "Opening", body: "Stock before you move.\n\nStrat by [Henke](https://example.com)." };
   *
   * export default defenderScript({
   *   id: "my-defender",
   *   name: "My defender",
   *   role: "defender",
   *   waves: [1],
   *   tutorials: [OPENING],
   *   *run(d) {
   *     d.showTutorial(OPENING, { ticks: 3 });
   *     yield* d.stock();
   *   },
   * });
   * ```
   */
  readonly tutorials?: readonly TutorialSlide[];
}

export interface DefenderScriptInfo<P extends Params = Params> extends ScriptInfoBase<P> {
  readonly role: "defender";
  /** Whether the script can use the jogre bones kit, which the team panel then offers to bring. */
  readonly bonesKit?: boolean;
  /** Plays the wave with the API, given the parameter values. Write it as a generator method, e.g. `*run(d) {}`. */
  run(d: DefenderApi, values: ParamValues<P>): ScriptSteps;
}

/**
 * A healer code as players write it, which the healer codes overlay shows. Each line is a call, with the healers' foods
 * in spawn order split by spaces. "(t)" means the last food lands at or after t seconds, and "[t]" that the rp lands
 * strictly before t. A line starting with "+" continues the call above. Other lines show as text, the first as a name.
 *
 * @example
 * ```ts
 * { text: "57s\n6 5 3(21) 4(27)\n0 0 0 0 spam spam" }
 * ```
 */
export interface HealerCode {
  readonly text: string;
  /** The toggle param that picks this code. A code without one plays while no other code's toggle is on. */
  readonly toggle?: string;
  /** The wave end the code aims for, in seconds. The last call shows healers whose poison kills them by then as done. */
  readonly end?: number;
  /**
   * The healers by spawn order whose first food the code lands after their spawn's poison timer, e.g. the 6s in W5 Cape.
   * The first call shows other healers poisoned late as missed.
   */
  readonly latePoison?: readonly number[];
  /** Codes played instead on a call or event, e.g. a 12s spraying the player, which swaps the 6s's and 12s's foods. */
  readonly swaps?: readonly CodeSwap[];
}

/**
 * A code played instead once the healer with the spawn order sprays the player before the time, in seconds, when the
 * first call's egg for the collector is the one given, or once a teammate says one of the calls in chat (e.g. "no b"),
 * ignoring case. Without an end of its own, it aims for the code's.
 */
export type CodeSwap = { readonly text: string; readonly end?: number } & (
  | { readonly sprayedBy: number; readonly before: number }
  | { readonly firstEgg: EggItem }
  | { readonly chat: readonly string[] }
);

export interface HealerScriptInfo<P extends Params = Params> extends ScriptInfoBase<P> {
  readonly role: "healer";
  /** The codes the script plays, for the healer codes overlay. */
  readonly codes?: readonly HealerCode[];
  /** Plays the wave with the API, given the parameter values. Write it as a generator method, e.g. `*run(h) {}`. */
  run(h: HealerApi, values: ParamValues<P>): ScriptSteps;
}

export interface TeammateScriptInfo<P extends Params = Params> extends ScriptInfoBase<P> {
  readonly role: Exclude<Role, "defender">;
  /** Plays the wave with the API, given the parameter values. Write it as a generator method, e.g. `*run(m) {}`. */
  run(player: PlayerApi, values: ParamValues<P>): ScriptSteps;
}
