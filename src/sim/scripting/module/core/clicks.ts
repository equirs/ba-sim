import type { Command, NpcSpell, PrayerName, RockOption } from "./commands";
import type { ChatChannel, EggAim, EggColor, HornCall, Tile, TrapName } from "./game-terms";
import type { EggItem, Food, HealerStock, ItemKind, PoisonFood } from "./items";
import type { CombatKind, CombatNpcView } from "./npc-views";

/**
 * Builds the commands for single clicks, to send several in one tick with `send`.
 *
 * @example
 * ```ts
 * // drops bad food and walks away in the same tick
 * yield* d.send(...d.clicks.drop(d.badFood), d.clicks.walk(tile(40, 33)));
 * ```
 *
 * @category What a player can do
 */
export interface Clicks {
  /** @category Walking */
  walk(to: Tile): Command;
  /** @category Food and items */
  take(at: Tile, item: ItemKind): Command;
  /** @category Food and items */
  stock(): Command;
  /** @category Food and items */
  repair(trap?: TrapName): Command;
  /**
   * Returns a Take option on the defender dispenser, which hands out five of the food.
   *
   * @category Food and items
   */
  takeFood(food: Food): Command;
  /** @category Food and items */
  stockPoison(): Command;
  /**
   * Returns a Take option on the healer dispenser, which hands out a vial or five of a food.
   *
   * @category Food and items
   */
  takePoison(item: HealerStock): Command;
  /**
   * Returns a use of the food on the healer with the spawn order.
   *
   * @category Food and items
   */
  feed(healer: number, food: PoisonFood): Command;
  /**
   * Returns drops of the first `count` items of the kind in the inventory, fewer if it holds fewer.
   *
   * @category Food and items
   */
  drop(kind: ItemKind, count?: number): Command[];
  /**
   * Returns a click that walks to an egg hopper and loads every egg that fits.
   *
   * @category Eggs and cannon
   */
  loadHopper(at: Tile): Command;
  /**
   * Returns a use of an egg on an egg hopper, which walks there and loads just that egg, e.g. to keep the last red.
   *
   * @example
   * ```ts
   * yield* d.send(d.clicks.loadOneEgg(tile(41, 34), "red-egg"));
   * ```
   *
   * @category Eggs and cannon
   */
  loadOneEgg(at: Tile, egg: EggItem): Command;
  /**
   * Returns a click on the collection bag, which moves its eggs into the inventory.
   *
   * @category Eggs and cannon
   */
  emptyBag(): Command;
  /**
   * Returns a click that walks to the attacker item machine and takes arrows.
   *
   * @category Food and items
   */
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
   *
   * @category Fighting
   */
  attack(npc: CombatNpcView): Command;
  /**
   * Returns a wield of the first item of the kind in the inventory, or nothing if it holds none.
   *
   * @category Fighting
   */
  wield(kind: ItemKind): Command[];
  /**
   * Returns a click on the combat tab button, from 0 at the top left.
   *
   * @category Fighting
   */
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
   *
   * @category Food and items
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
   *
   * @category Stalls and forcing
   */
  read(item: ItemKind): Command[];
  /**
   * Returns a Feel of the first item of the kind, a locator orb, or nothing if the inventory holds none. See {@link Command}.
   *
   * @category Stalls and forcing
   */
  feel(item: ItemKind): Command[];
  /**
   * Returns a Drink of the first item of the kind (a potion dose or the shrink-me-quick), or nothing if the inventory
   * holds none. See {@link Command}.
   *
   * @category Stalls and forcing
   */
  drink(item: ItemKind): Command[];
  /**
   * Returns a Study of the first item of the kind, Nuff's certificate, or nothing if the inventory holds none.
   *
   * @category Stalls and forcing
   */
  study(item: ItemKind): Command[];
  /**
   * Returns a Preach of the first item of the kind, the Book of Egg, or nothing if the inventory holds none.
   *
   * @category Stalls and forcing
   */
  preach(item: ItemKind): Command[];
  /**
   * Returns a Scan of the first item of the kind, the commorb v2, or nothing if the inventory holds none.
   *
   * @category Stalls and forcing
   */
  scan(item: ItemKind): Command[];
  /**
   * Returns the Skill Cape emote, which stalls with the worn skillcape's emote. See {@link Command}.
   *
   * @example
   * ```ts
   * yield* d.send(...d.clicks.wield("herblore-cape"), d.clicks.capeEmote());
   * ```
   *
   * @category Stalls and forcing
   */
  capeEmote(): Command;
  /**
   * Returns Escape, which closes the open interface. See {@link Command}.
   *
   * @category Stalls and forcing
   */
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
   *
   * @category Food and items
   */
  again(): Command[];
  /**
   * Returns a click on the spec bar, which lights or unlights it.
   *
   * @category Fighting
   */
  toggleSpec(): Command;
  /**
   * Returns a click that walks to the collector converter and converts the eggs held.
   *
   * @category Eggs and cannon
   */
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
   *
   * @category Fighting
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
   *
   * @category Scenery
   */
  scenery(at: Tile, op: string): Command;
  /**
   * Returns a click that walks to an egg launcher and opens its menu.
   *
   * @category Eggs and cannon
   */
  openLauncher(at: Tile): Command;
  /**
   * Returns a click on the launcher's menu, which fires at the nearest of that kind and stalls for the egg's flight.
   *
   * @category Eggs and cannon
   */
  fire(egg: EggColor, at: EggAim): Command;
  /**
   * Returns a click on the launcher menu's close button.
   *
   * @category Eggs and cannon
   */
  closeLauncher(): Command;
  /**
   * Returns a click on Yes, or No, on the open destroy confirm.
   *
   * @category Food and items
   */
  confirmDestroy(yes?: boolean): Command;
  /**
   * Returns the zombie hand emote, which stalls movement.
   *
   * @category Stalls and forcing
   */
  emote(): Command;
  /**
   * Returns a click on the Uri transform emote, a stall that needs no item.
   *
   * @category Stalls and forcing
   */
  uriTransform(): Command;
  /**
   * Returns an Interact on the first item of the kind, the pet rock, or nothing if the inventory holds none.
   *
   * @category Stalls and forcing
   */
  petRock(item: ItemKind): Command[];
  /**
   * Returns a click on an option of the pet rock's open options menu. See {@link Command}.
   *
   * @category Stalls and forcing
   */
  rockOption(option: RockOption): Command;
  /**
   * Returns a click on the open chat line's continue, which starts the pet rock's Fetch or Stay.
   *
   * @category Stalls and forcing
   */
  continueChat(): Command;
  /**
   * Returns a click on the Account Management tab's Bond Pouch button, which opens the bank PIN pad.
   *
   * @category Stalls and forcing
   */
  bondPouch(): Command;
  /**
   * Returns the PIN the bank PIN pad sends once its 4 digits are clicked. See {@link Command}.
   *
   * @category Stalls and forcing
   */
  enterPin(pin: string): Command;
  /** @category Walking */
  toggleRun(): Command;
  /**
   * Returns a click on the prayer, whose message box can hold the wave. See {@link Command}.
   *
   * @category Fighting
   */
  prayer(name: PrayerName): Command;
  /**
   * Returns the click with ctrl held, if it walks or interacts. See {@link Command}.
   *
   * @example
   * ```ts
   * // walks there with run on
   * yield* d.send(d.clicks.ctrl(d.clicks.walk(tile(40, 33))));
   * ```
   *
   * @category Walking
   */
  ctrl(click: Command): Command;
  /**
   * Returns a horn call telling the partner the call, which is all the horn does. See {@link PlayerApi.keepCalling}.
   *
   * @category Calls and chat
   */
  tell(call: HornCall): Command;
  /**
   * Returns a typed message, sent to friends chat unless another channel is given.
   *
   * @category Calls and chat
   */
  chat(text: string, channel?: ChatChannel): Command;
}
