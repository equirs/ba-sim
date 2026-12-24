import type { Clicks } from "./clicks";
import type { Command } from "./commands";
import type { ChatChannel, Direction, EggAim, EggColor, HornCall, Tile, TrapName } from "./game-terms";
import type { ChatMessageView, GameView } from "./game-view";
import type { Food, HealerStock, ItemKind, PoisonFood, StallName } from "./items";
import type { PlayerView } from "./player-view";
import type { TutorialOptions, TutorialSlide } from "./tutorials";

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
 *
 * @category Writing a script
 */
export type ScriptSteps<Result = void> = Generator<readonly Command[], Result, void>;

/**
 * What a script can see and do in any role.
 *
 * @category What a player can do
 */
export interface PlayerApi {
  /** @category Game and player */
  readonly game: GameView;
  /** @category Game and player */
  readonly me: PlayerView;
  /** @category Sending clicks */
  readonly clicks: Clicks;
  /**
   * The last tick that finished.
   *
   * @category Game and player
   */
  readonly tick: number;
  /**
   * The time the Ba Minigame wave timer shows, in seconds.
   *
   * @category Game and player
   */
  readonly time: number;
  /**
   * The call the partner told by horn since the call change, or null until they tell it. It's an attack style for an
   * attacker, an egg for a collector, poison for a healer and food for a defender. A defender also reads the healer's
   * food letter in friends chat (e.g. "T"), which a healer without a horn types.
   *
   * @category Game and player
   */
  readonly heard: HornCall | null;
  /**
   * The call the role tells its partner, which its interface shows, or null before the first call.
   *
   * @category Game and player
   */
  readonly toTell: HornCall | null;
  /**
   * Waits until a call is heard and returns it.
   *
   * @example
   * ```ts
   * const food = yield* d.hearCall();
   * yield* d.drop(3, food);
   * ```
   *
   * @category Waiting
   */
  hearCall(): ScriptSteps<HornCall>;
  /**
   * The typed messages the player's chatbox shows, oldest first: friends chat, and public chat from players in range.
   *
   * @category Game and player
   */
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
   *
   * @category Calls and chat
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
   *
   * @category Calls and chat
   */
  holdCalls(): void;
  /**
   * Records that the script reached a point, with the last finished tick, for sweep reports.
   *
   * @example
   * ```ts
   * d.note(`stocked at ${d.time.toFixed(1)}`);
   * ```
   *
   * @category Notes, marks and tutorials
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
   *
   * @category Notes, marks and tutorials
   */
  mark(at: Tile, label?: string, color?: string): void;
  /** @category Notes, marks and tutorials */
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
   *
   * @category Notes, marks and tutorials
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
   *
   * @category Walking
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
   *
   * @category Walking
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
   *
   * @category Walking
   */
  previewSteps(...commands: Command[]): Tile[];
  /**
   * Sends commands and waits one tick, while they apply.
   *
   * @example
   * ```ts
   * yield* d.send(d.clicks.walk(tile(40, 33)), d.clicks.toggleRun());
   * ```
   *
   * @category Sending clicks
   */
  send(...commands: Command[]): ScriptSteps;
  /**
   * @example
   * ```ts
   * yield* d.wait(2);
   * ```
   *
   * @category Waiting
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
   *
   * @category Waiting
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
   *
   * @category Waiting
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
   *
   * @category Walking
   */
  startWalking(to: Tile): ScriptSteps;
  /**
   * Opens the launcher if needed and fires an egg, then waits out the stall. The egg goes at the nearest of the kind.
   *
   * @example
   * ```ts
   * yield* d.shoot(EAST_LAUNCHER, "red", "healer");
   * ```
   *
   * @category Cannon and stalls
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
   *
   * @category Walking
   */
  waitUntilOn(at: Tile): ScriptSteps;
  /**
   * Walks to the tile and waits to arrive, or for the path to end if it can't be reached.
   *
   * @example
   * ```ts
   * yield* d.walkTo(EAST_OF_TRAP);
   * ```
   *
   * @category Walking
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
   *
   * @category Food and items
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
   *
   * @category Food and items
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
   *
   * @category Food and items
   */
  dropAndWalk(count: number, to: Tile, kind?: ItemKind): ScriptSteps;
  /**
   * Picks up an item and waits until it is in the inventory.
   *
   * @example
   * ```ts
   * yield* d.take(NEXT_TO_TRAP, yield* d.hearCall());
   * ```
   *
   * @category Food and items
   */
  take(at: Tile, kind: ItemKind): ScriptSteps;
  /**
   * Does the zombie hand emote, which stalls movement.
   *
   * @example
   * ```ts
   * yield* d.emote();
   * ```
   *
   * @category Cannon and stalls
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
   *
   * @category Calls and chat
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
   *
   * @category Cannon and stalls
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
   *
   * @category Cannon and stalls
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
   *
   * @category Cannon and stalls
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
   *
   * @category Cannon and stalls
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
   *
   * @category Waiting
   */
  firstMovementOf(n: number): ScriptSteps<Direction | null>;
}

/**
 * What a defender script can see and do: the player API, plus food and trap actions.
 *
 * @category What a player can do
 */
export interface DefenderApi extends PlayerApi {
  /** @category Game and player */
  readonly heard: Food | null;
  /** @category Game and player */
  readonly toTell: PoisonFood | null;
  /** @category Waiting */
  hearCall(): ScriptSteps<Food>;
  /**
   * The food that doesn't match the heard call, e.g. for a trail nothing should eat. Throws before a call is heard.
   *
   * @category Food and items
   */
  readonly badFood: Food;
  /**
   * Stocks up and waits until the food is in the inventory.
   *
   * @example
   * ```ts
   * yield* d.waitUntilTime(0.6);
   * yield* d.stock();
   * ```
   *
   * @category Food and items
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
   *
   * @category Food and items
   */
  repair(trap?: TrapName): ScriptSteps;
}

/**
 * The API for scripts in the healer role.
 *
 * @category What a player can do
 */
export interface HealerApi extends PlayerApi {
  /** @category Game and player */
  readonly heard: PoisonFood | null;
  /** @category Game and player */
  readonly toTell: Food | null;
  /** @category Waiting */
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
   *
   * @category Food and items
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
   *
   * @category Food and items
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
   *
   * @category Food and items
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
   *
   * @category Food and items
   */
  alchHorn(spell?: "low" | "high"): ScriptSteps;
}
