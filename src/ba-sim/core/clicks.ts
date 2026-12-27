import type { Command, NpcSpell, PrayerName, RockOption } from "./commands";
import type { ChatChannel, EggAim, EggColor, HornCall, Tile, TrapName } from "./game-terms";
import type { EggItem, ItemKind } from "./items";
import type { CombatKind } from "./npc-views";

/**
 * Builds the commands for single clicks, to send several in one tick with `send`.
 *
 * @example
 * ```ts
 * // drops bad food and walks away in the same tick
 * yield* d.send(...d.clicks.drop(1, d.badFood), d.clicks.walk(tile(40, 33)));
 * ```
 *
 * @category Basic actions
 */
export interface Clicks {
  /** @category Walking */
  walk(to: Tile): Command;
  /** @category Food and items */
  take(at: Tile, item: ItemKind): Command;
  /**
   * Returns a repair of the trap, the east one by default.
   *
   * @category Food and items
   */
  repair(trap?: TrapName): Command;
  /**
   * Returns drops of the first `count` items of the kind in the inventory, or as many as it holds.
   *
   * @category Food and items
   */
  drop(count: number, kind: ItemKind): Command[];
  /**
   * Returns destroys of `count` items of the kind in the inventory, or as many as it holds. Food goes at once. Other
   * items, e.g. a healer's vial, open a confirm that {@link Clicks.confirmDestroy} answers.
   *
   * @example
   * ```ts
   * yield* h.send(...h.clicks.destroy(2, "poisoned-tofu"));
   * ```
   *
   * @category Food and items
   */
  destroy(count: number, kind: ItemKind): Command[];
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
   * Returns a wield of the first item of the kind in the inventory, or nothing if it holds none.
   *
   * @category Fighting
   */
  wield(kind: ItemKind): Command[];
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
   * // each read closes the interface before it, which leaves the second interfaces of the note and tablet queued
   * yield* d.send(...d.clicks.read("scrawled-note"), ...d.clicks.read("stone-tablet"), ...d.clicks.read("stone-tablet"));
   * ```
   *
   * @category Stalls and forcing
   */
  read(item: ItemKind): Command[];
  /**
   * Returns a Feel of the first item of the kind, a locator orb, or nothing if the inventory holds none. See
   * {@link Command}.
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
   * Returns the player's last interact click again, or nothing if they aren't walking to operate something. Clicks on
   * the inventory or horn, e.g. a drop, cancel that click but keep the path, so send this after them.
   *
   * @example
   * ```ts
   * // drops a food on the way to the logs without losing the logs' click
   * yield* d.send(...d.clicks.drop(1, "tofu"), ...d.clicks.again());
   * ```
   *
   * @category Food and items
   */
  again(): Command[];
  /**
   * Returns a click that casts the spell at the NPC, walking into range if needed. It fails for lack of runes, but
   * makes the NPC the last one the player interacted with. While the player then stands under it on the way to another
   * interact click (a red click), the NPC can't move, e.g. so a lured healer can't poison them.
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
   * Returns a click on an op of the scenery whose south-west corner is on the tile, which walks beside it. It only
   * shows a message so far.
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
