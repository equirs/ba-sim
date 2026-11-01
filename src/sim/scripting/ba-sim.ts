// The types of the "ba-sim" module that scripts import. The editor loads this file as that module's declarations, so
// it holds only declarations, and its docs are the ones script authors see. Import only types from it: the functions
// it declares live in sandbox/script-module.ts.

/** A tile in region-local coordinates, with y increasing to the north. */
export interface Tile {
  readonly x: number;
  readonly y: number;
}

export declare function tile(x: number, y: number): Tile;

export declare function sameTile(a: Tile, b: Tile): boolean;

/** Returns the number of king moves between two tiles. */
export declare function chebyshev(a: Tile, b: Tile): number;

export type Role = "defender" | "attacker" | "healer" | "collector";

export type Food = "crackers" | "tofu" | "worms";

export type ItemKind = Food | "horn" | "logs" | "hammer";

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
  | { readonly kind: "dispenser" }
  | { readonly kind: "trap"; readonly trap: TrapName };

/** A click, applied on the tick after it is sent. `slot` counts inventory slots from 0. */
export type Command =
  | { readonly type: "walk"; readonly target: Tile }
  | { readonly type: "interact"; readonly target: Target }
  | { readonly type: "drop"; readonly slot: number }
  | { readonly type: "destroy"; readonly slot: number }
  | { readonly type: "swap"; readonly from: number; readonly to: number }
  | { readonly type: "emote" }
  | { readonly type: "stall"; readonly stall: StallName }
  | { readonly type: "toggle-run" };

export interface ItemView {
  readonly kind: ItemKind;
  readonly tile: Tile;
}

export interface RunnerView {
  /** The spawn order, from 1. */
  readonly id: number;
  readonly position: Tile;
  readonly destination: Tile;
  /** The food the runner walks to eat, if any. */
  readonly target: ItemView | null;
  /** The tick of the runner's 10-tick cycle, from 1 on the tick it spawns. */
  readonly cycleTick: number;
  readonly dying: boolean;
  readonly freeMovements: readonly Direction[];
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
  /** The runners in the arena, in spawn order. */
  readonly runners: RunnerView[];
  /** Returns the runner that spawned nth, from 1, even after it has left the arena. */
  runner(n: number): RunnerView | undefined;
  readonly runnersKilled: number;
  /** How many runners are still to kill, counting ones not spawned yet but not ones dying. */
  readonly runnersLeft: number;
  readonly traps: Record<TrapName, TrapView>;
  /** Returns the items on the tile, oldest first. */
  groundAt(at: Tile): ItemView[];
  /** Returns whether a healer spawning now would see the tile. Temporary, until healers make their own sight checks. */
  healerSpawnCanSee(at: Tile): boolean;
}

/** What a script sees of its own player. */
export interface PlayerView {
  /** The true tile. */
  readonly position: Tile;
  /** The end of the current path, if any. */
  readonly destination: Tile | null;
  /** Whether the player is neither walking to operate something nor busy with an activity, e.g. a repair. */
  readonly idle: boolean;
  /** The inventory's 28 slots, empty ones null. */
  readonly inventory: (ItemKind | null)[];
  count(kind: ItemKind): number;
}

/** Builds the commands for single clicks, to send several in one tick with `send`. */
export interface Clicks {
  walk(to: Tile): Command;
  take(at: Tile, item: ItemKind): Command;
  stock(): Command;
  repair(trap?: TrapName): Command;
  /** Returns drops of the first `count` items of the kind in the inventory, fewer if it holds fewer. */
  drop(kind: ItemKind, count?: number): Command[];
  /** Returns the zombie hand emote, which stalls movement. */
  emote(): Command;
  stall(name: StallName): Command;
  toggleRun(): Command;
}

/**
 * A script's progress. Each `yield` sends commands, as clicks during the tick that just ended, and resumes after the
 * next tick, once they have applied. Pass steps on with `yield*`, e.g. `yield* d.walkTo(tile(30, 30))`.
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
  /** Records that the script reached a point, with the last finished tick, for sweep reports. */
  note(label: string): void;
  /** Returns how many ticks the player's current path takes, 0 when standing still. */
  ticksToArrive(): number;
  /** Sends commands and waits one tick, while they apply. */
  send(...commands: Command[]): ScriptSteps;
  wait(ticks?: number): ScriptSteps;
  /** Waits until the condition holds after a tick, or `limit` ticks (300 by default) pass. Returns whether it held. */
  waitUntil(condition: () => boolean, limit?: number): ScriptSteps<boolean>;
  /** Waits until the wave timer shows the time, so a command sent next is a click at that time (e.g. 24.0). */
  waitUntilTime(seconds: number): ScriptSteps;
  /** Starts walking without waiting, e.g. to drop food on the way. */
  startWalking(to: Tile): ScriptSteps;
  /** Waits until the player's true tile is the tile, e.g. to drop food that lands a step further along the path. */
  waitUntilOn(at: Tile): ScriptSteps<boolean>;
  /** Walks to the tile and waits to arrive, or for the path to end if it can't be reached. */
  walkTo(to: Tile): ScriptSteps;
  /** Drops the first `count` items of the kind, `perTick` per tick. */
  drop(kind: ItemKind, count: number, perTick?: number): ScriptSteps;
  /**
   * Drops items on the destination once the player arrives. Given a next tile, walks on in the same tick, as fast
   * players click both while standing there: the drop lands before that tick's movement.
   */
  dropOnArrival(kind: ItemKind, count: number, thenWalkTo?: () => Tile | null): ScriptSteps;
  /** Drops items and walks on in the same tick, so they land on the player's tile before they move. */
  dropAndWalk(kind: ItemKind, count: number, to: Tile): ScriptSteps;
  /** Picks up an item and waits until it is in the inventory. */
  take(at: Tile, kind: ItemKind): ScriptSteps;
  /** Does the zombie hand emote, which stalls movement. */
  emote(): ScriptSteps;
  /** Starts a stall, e.g. a skillcape emote. */
  stall(name: StallName): ScriptSteps;
  /** Waits for runner n's first free movement and returns its direction, or null if it never makes one. */
  firstMovementOf(n: number): ScriptSteps<Direction | null>;
}

/** What a defender script can see and do: the player API, plus food and trap actions. */
export interface DefenderApi extends PlayerApi {
  /** The food that doesn't match the call, which the script drops as bad food. */
  readonly badFood: Food;
  /** Drops food matching the call, `perTick` per tick, and waits for the last to land. */
  dropCall(count: number, perTick?: number): ScriptSteps;
  /** Drops food that doesn't match the call, e.g. for a trail nothing should eat. */
  dropBad(count: number, perTick?: number): ScriptSteps;
  /**
   * Drops one bad food on the tile once the player stands on it, e.g. a trail dropped while running past. A drop lands
   * on the true tile the player clicked from, so this waits for the path to stop there, or to end.
   */
  dropBadOn(at: Tile): ScriptSteps;
  /** Drops food matching the call on the destination once the player arrives, all at once. */
  dropCallOnArrival(count: number, thenWalkTo?: () => Tile | null): ScriptSteps;
  /** Stocks up and waits until the food is in the inventory. */
  stock(): ScriptSteps;
  /** Repairs the trap and waits until the repair finishes. */
  repair(trap?: TrapName): ScriptSteps;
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
  readonly tags?: readonly string[];
  /** Values a preset can change, by name, each with a label and a default. */
  readonly params: P;
}

export interface DefenderScriptInfo<P extends Params = Params> extends ScriptInfoBase<P> {
  readonly role: "defender";
  /** Returns the script for the parameter values, a generator function that plays with the API it is given. */
  create(values: ParamValues<P>): (d: DefenderApi) => ScriptSteps;
}

export interface TeammateScriptInfo<P extends Params = Params> extends ScriptInfoBase<P> {
  readonly role: Exclude<Role, "defender">;
  /** Returns the script for the parameter values, a generator function that plays with the API it is given. */
  create(values: ParamValues<P>): (player: PlayerApi) => ScriptSteps;
}

/** Returns the defender script info as given, typing `create`'s values from the params. Default-export the result. */
export declare function defenderScript<P extends Params>(info: DefenderScriptInfo<P>): DefenderScriptInfo<P>;

/** Returns the teammate script info as given, typing `create`'s values from the params. Default-export the result. */
export declare function teammateScript<P extends Params>(info: TeammateScriptInfo<P>): TeammateScriptInfo<P>;
