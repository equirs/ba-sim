// The types of the "ba-sim" module that scripts import, whose docs script authors see. The sim's own classes implement
// them.

import type { CombatKind, CombatNpcView, HealerView, RunnerView } from "./npc-views";

export * from "./npc-views";

/** A tile in region-local coordinates, with y increasing to the north. */
export interface Tile {
  readonly x: number;
  readonly y: number;
}

export type Role = "defender" | "attacker" | "healer" | "collector";

/** A place in the scroll order, from the scroller in slot 1 to the defender in slot 5. */
export type Slot = 1 | 2 | 3 | 4 | 5;

export type Food = "crackers" | "tofu" | "worms";

export type PoisonFood = "poisoned-tofu" | "poisoned-worms" | "poisoned-meat";
export type EggColor = "red" | "green" | "blue";
/** The kind of penance a shot aims at. */
export type EggAim = "runner" | "healer" | "fighter" | "ranger";

/** What the healer dispenser's Take options hand out. */
export type HealerStock = PoisonFood | "vial";

export type ItemKind =
  | Food
  | PoisonFood
  | "horn"
  | "healer-horn"
  | "vial"
  | "logs"
  | "hammer"
  | "red-egg"
  | "green-egg"
  | "blue-egg"
  | "bullet-arrow"
  | "field-arrow"
  | "blunt-arrow"
  | "barbed-arrow"
  | "attacker-horn"
  | "collector-horn"
  | "collection-bag"
  | WeaponKind
  | "void-ranger-helm"
  | "void-melee-helm"
  | "elite-void-top"
  | "elite-void-robe"
  | "void-knight-gloves"
  | "amulet-of-rancour"
  | "infernal-max-cape"
  | "avernic-treads-max"
  | "ultor-ring";

export type EquipmentSlot =
  "head" | "cape" | "neck" | "weapon" | "body" | "shield" | "legs" | "hands" | "feet" | "ring" | "ammo";

/** The style an attacker is called, which the collector tells them. */
export type AttackStyle = "accurate" | "aggressive" | "defensive" | "controlled";

/** A call a horn tells a partner: the attacker's egg, the collector's style, the healer's food or the defender's poison. */
export type HornCall = "red-egg" | "green-egg" | "blue-egg" | AttackStyle | Food | PoisonFood;

/** The attacker's weapons. */
export type WeaponKind =
  "3rd-age-bow" | "venator-bow" | "dark-bow" | "magic-shortbow-i" | "dragon-claws" | "toxic-blowpipe";

/** A direction a runner can move freely in, away from the trail. */
export type Direction = "south" | "west" | "east";

export type TrapName = "east" | "west";

/** A skillcape emote or other action that freezes the player. A scroller's stall delays the wave's spawns and calls. */
export type StallName =
  | "achievement-cape"
  | "cooking-cape"
  | "smithing-cape"
  | "woodcutting-cape"
  | "quest-cape"
  | "strength-cape"
  | "sailing-cape"
  | "herblore-cape"
  | "crafting-cape"
  | "fletching-cape"
  | "construction-cape"
  | "hunter-cape"
  | "fishing-cape"
  | "farming-cape"
  | "prayer-cape"
  | "runecrafting-cape"
  | "ranged-cape"
  | "banana-cape"
  | "defence-cape"
  | "max-cape"
  | "mining-cape"
  | "agility-cape"
  | "firemaking-cape"
  | "attack-cape"
  | "hitpoints-cape"
  | "slayer-cape"
  | "magic-cape"
  | "thieving-cape"
  | "mind-shield"
  | "stacked-interface"
  | "scrawled-note"
  | "commorb"
  | "nuffs-study"
  | "shrink"
  | "book-of-egg"
  | "uri-emote"
  | "fetch-rock"
  | "stay-rock"
  | "stroke-rock"
  | "wrong-pin-2x"
  | "wrong-pin-3x";

/** Something a player can walk to and operate. */
export type Target =
  | { readonly kind: "ground-item"; readonly tile: Tile; readonly item: ItemKind }
  | { readonly kind: "dispenser"; readonly take?: Food }
  | { readonly kind: "healer-dispenser"; readonly take?: HealerStock }
  | { readonly kind: "trap"; readonly trap: TrapName }
  | { readonly kind: "healer"; readonly id: number; readonly food: PoisonFood }
  /** An egg launcher, whose menu opens once the player arrives. */
  | { readonly kind: "launcher"; readonly tile: Tile }
  /** An egg hopper, which takes all the eggs that fit. */
  | { readonly kind: "hopper"; readonly tile: Tile }
  /** The collector converter, which changes the color of the eggs held. */
  | { readonly kind: "converter" }
  | { readonly kind: "attacker-dispenser" }
  /** Attacks a fighter or ranger until it dies. A stand-in attack kills it with one shot, given arrows. */
  | { readonly kind: "attack"; readonly npc: CombatKind; readonly id: number; readonly standIn?: boolean }
  /** Using an item that has no effect on the target, e.g. worms on a teammate. */
  | { readonly kind: "use"; readonly item: ItemKind; readonly on: UseOn };

/** Something a player can use an inventory item on. */
export type UseOn =
  | { readonly kind: "ground-item"; readonly tile: Tile; readonly item: ItemKind }
  | { readonly kind: "dispenser" }
  | { readonly kind: "healer-dispenser" }
  | { readonly kind: "trap"; readonly trap: TrapName }
  | { readonly kind: "healer"; readonly id: number }
  | { readonly kind: "runner"; readonly id: number }
  | { readonly kind: "egg-launcher"; readonly tile: Tile }
  /** A teammate, by their place in the game's participants. */
  | { readonly kind: "player"; readonly index: number }
  | {
      readonly kind: "object";
      readonly id: number;
      readonly name: string;
      readonly tile: Tile;
      readonly width: number;
      readonly height: number;
    };

/**
 * A click, applied on the tick after it is sent. `slot` counts inventory slots from 0. `ctrl` marks a click with ctrl
 * held, which walks when run is on, or runs when it is off, until the path ends.
 */
export type Command =
  | { readonly type: "walk"; readonly target: Tile; readonly ctrl?: true }
  | { readonly type: "interact"; readonly target: Target; readonly ctrl?: true }
  | { readonly type: "drop"; readonly slot: number }
  /** Destroys food at once. Other items, e.g. the healer's vial, open a confirm first. */
  | { readonly type: "destroy"; readonly slot: number }
  /** Answers the open destroy confirm. Yes destroys the item on the next tick. */
  | { readonly type: "confirm-destroy"; readonly yes: boolean }
  | { readonly type: "swap"; readonly from: number; readonly to: number }
  | { readonly type: "empty-bag" }
  /** Uses one inventory item on another. */
  | { readonly type: "use-item"; readonly from: number; readonly to: number }
  /** Casts alchemy on an inventory item. A healer's horn gives 0 gp, so this frees its slot. */
  | { readonly type: "alch"; readonly spell: "low" | "high"; readonly slot: number }
  /** Fires an egg from the launcher the player has open. */
  | { readonly type: "fire"; readonly egg: EggColor; readonly at: EggAim }
  /** Closes the launcher's menu with its close button. */
  | { readonly type: "close-launcher" }
  /** Wears the gear in the inventory slot, before an attack clicked on the same tick. */
  | { readonly type: "wield"; readonly slot: number }
  /** Moves the worn item into the inventory. */
  | { readonly type: "remove"; readonly slot: EquipmentSlot }
  /** Lights or unlights the spec bar. */
  | { readonly type: "toggle-spec" }
  /** Picks a combat tab button, from 0 at the top left. */
  | { readonly type: "attack-style"; readonly button: number }
  /** Tells the partner a call with the role's horn. */
  | { readonly type: "tell"; readonly call: HornCall }
  | { readonly type: "emote" }
  | { readonly type: "stall"; readonly stall: StallName }
  | { readonly type: "toggle-run" }
  /** Examines a thing by its menu name, which sends its examine text to the chatbox. */
  | { readonly type: "examine"; readonly kind: "npc" | "object" | "item"; readonly name: string };

export interface ItemView {
  readonly kind: ItemKind;
  readonly tile: Tile;
}

/** A player on the team, the script's own included. */
export interface TeammateView {
  readonly slot: Slot;
  readonly role: Role;
  /** The seat's name in the scroll order, e.g. "2nd attacker", or "main healer" in a duo heal. */
  readonly name: string;
  /** The true tile. */
  readonly position: Tile;
  /** The end of the current path, if any. */
  readonly destination: Tile | null;
  /** Whether the player is neither walking to operate something nor busy with an activity, e.g. a repair. */
  readonly idle: boolean;
}

export interface TrapView {
  readonly charges: number;
  readonly needsRepair: boolean;
}

/** What a script sees of the game. Reads return copies. Ticks are numbered as the plugin logs number them. */
export interface GameView {
  /** The last tick that finished. Commands sent now apply on the next one. */
  readonly tick: number;
  /** The time the Ba Minigame wave timer shows, in seconds. */
  readonly time: number;
  readonly wave: number;
  readonly call: Food;
  /** The food that poisons penance healers now. */
  readonly poisonCall: PoisonFood;
  /**
   * The runners in the arena, in spawn order.
   *
   * @example
   * ```ts
   * const westRunners = d.game.runners.filter((runner) => runner.freeMovements[0] === "west");
   * ```
   */
  readonly runners: RunnerView[];
  /**
   * Returns the runner that spawned nth, from 1, even after it has left the arena.
   *
   * @example
   * ```ts
   * yield* d.waitUntil(() => d.game.runner(1)?.dying === true);
   * ```
   */
  runner(n: number): RunnerView | undefined;
  readonly runnersKilled: number;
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
  readonly healers: HealerView[];
  /** The fighters and rangers on the floor, dying ones included. */
  readonly combatNpcs: CombatNpcView[];
  readonly healersKilled: number;
  /** The eggs of a color both launchers share, which a shot takes out 4 ticks later unless the scroller is stalled. */
  eggsLoaded(color: EggColor): number;
  /** The egg color called for the collector. An egg of another color explodes when taken. */
  readonly eggCall: "red-egg" | "green-egg" | "blue-egg";
  /** The style called for the attackers. Hits in another style deal no damage. */
  readonly attackCall: AttackStyle;
  /** The tick after the scroller's latest stall, or null before their first. */
  readonly stallEndsOn: number | null;
  /** How many healers the wave has in all, reserves included. */
  readonly healersTotal: number;
  readonly traps: Record<TrapName, TrapView>;
  /**
   * Returns the items on the tile, oldest first.
   *
   * @example
   * ```ts
   * const trapFood = d.game.groundAt(NORTH_OF_TRAP).filter((item) => item.kind === d.call).length;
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
  /** Whether the player is neither walking to operate something nor busy with an activity, e.g. a repair. */
  readonly idle: boolean;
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
  /**
   * @example
   * ```ts
   * if (d.me.count(d.call) < 2) {
   *   yield* d.stock();
   * }
   * ```
   */
  count(kind: ItemKind): number;
}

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
  /** Returns a click on the collection bag, which moves its eggs into the inventory. */
  emptyBag(): Command;
  /** Returns a click that walks to the attacker item machine and takes arrows. */
  takeArrows(): Command;
  /**
   * Returns an attack on a fighter or ranger. A stand-in attack, the default, walks into range and kills it with one
   * shot, given arrows. A real one attacks with the worn weapon until it dies.
   *
   * @example
   * ```ts
   * const fighter = d.game.combatNpcs.find((npc) => npc.kind === "fighter" && !npc.dying);
   * if (fighter !== undefined) {
   *   yield* d.send(...d.clicks.wield("dragon-claws"), d.clicks.attack(fighter, { standIn: false }));
   * }
   * ```
   */
  attack(npc: CombatNpcView, options?: { readonly standIn?: boolean }): Command;
  /** Returns a wield of the first item of the kind in the inventory, or nothing if it holds none. */
  wield(kind: ItemKind): Command[];
  /** Returns a click on the combat tab button, from 0 at the top left. */
  attackStyle(button: number): Command;
  /** Returns a click on the spec bar, which lights or unlights it. */
  toggleSpec(): Command;
  /** Returns a click that walks to the collector converter and converts the eggs held. */
  convertEggs(): Command;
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
  stall(name: StallName): Command;
  toggleRun(): Command;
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
  readonly call: Food;
  /**
   * Tells the partner each call with the role's horn from now on, even after the script ends: at the start and a tick
   * after each call change. Partners otherwise hear nothing, as with a player who never calls.
   *
   * @example
   * ```ts
   * // first thing in a script's run
   * d.keepCalling();
   * ```
   */
  keepCalling(): void;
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
   * Drops the first `count` items of the kind, `perTick` per tick, and waits for the last to land. Drops food matching
   * the call unless given another kind, e.g. `d.drop(1, d.badFood)`.
   *
   * @example
   * ```ts
   * yield* d.drop(3);
   * yield* d.drop(1, d.badFood);
   * // five in one tick
   * yield* d.drop(5, d.call, 5);
   * ```
   */
  drop(count: number, kind?: ItemKind, perTick?: number): ScriptSteps;
  /**
   * Drops items on the destination all at once when the player arrives, food matching the call unless given another
   * kind. Given a next tile, walks on in the same tick, as fast players click both while standing there: the drop lands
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
   * Drops items and walks on in the same tick, so they land on the player's tile before they move.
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
   * yield* d.take(NEXT_TO_TRAP, d.call);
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
   * Starts a stall, e.g. a skillcape emote.
   *
   * @example
   * ```ts
   * yield* d.stall("herblore-cape");
   * ```
   */
  stall(name: StallName): ScriptSteps;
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
  /** The food that doesn't match the call, e.g. for a trail nothing should eat. */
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
   *     yield* h.takePoison(h.game.poisonCall);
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

export type Param = SecondsParam | TileParam;
export type Params = Readonly<Record<string, Param>>;
export type ParamValues<P extends Params = Params> = { readonly [K in keyof P]: P[K]["default"] };

interface ScriptInfoBase<P extends Params> {
  /** Names the script in presets, e.g. "w6-60s". Keep it when the name changes. */
  readonly id: string;
  readonly name: string;
  readonly waves: readonly number[];
  /**
   * Values a preset can change, by name, each with a label and a default.
   *
   * @example
   * ```ts
   * import { defenderScript } from "ba-sim";
   *
   * export default defenderScript({
   *   id: "my-defender",
   *   name: "My defender",
   *   role: "defender",
   *   waves: [1],
   *   params: { stockClick: { kind: "seconds", label: "Stock click", default: 0.6 } },
   *   *run(d, { stockClick }) {
   *     yield* d.waitUntilTime(stockClick);
   *     yield* d.stock();
   *   },
   * });
   * ```
   */
  readonly params?: P;
}

export interface DefenderScriptInfo<P extends Params = Params> extends ScriptInfoBase<P> {
  readonly role: "defender";
  /** Plays the wave with the API, given the parameter values. Write it as a generator method, e.g. `*run(d) {}`. */
  run(d: DefenderApi, values: ParamValues<P>): ScriptSteps;
}

export interface HealerScriptInfo<P extends Params = Params> extends ScriptInfoBase<P> {
  readonly role: "healer";
  /** Plays the wave with the API, given the parameter values. Write it as a generator method, e.g. `*run(h) {}`. */
  run(h: HealerApi, values: ParamValues<P>): ScriptSteps;
}

export interface TeammateScriptInfo<P extends Params = Params> extends ScriptInfoBase<P> {
  readonly role: Exclude<Role, "defender">;
  /** Plays the wave with the API, given the parameter values. Write it as a generator method, e.g. `*run(m) {}`. */
  run(player: PlayerApi, values: ParamValues<P>): ScriptSteps;
}
