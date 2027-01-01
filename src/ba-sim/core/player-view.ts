import type { Slot, Tile } from "./game-terms";
import type { PlayerHitsplatView } from "./game-view";
import type { ItemKind, StallName } from "./items";

/**
 * What a script sees of its own player.
 *
 * @category Reading game state
 */
export interface PlayerView {
  /** @category Movement */
  readonly slot: Slot;
  /**
   * The true tile.
   *
   * @category Movement
   */
  readonly position: Tile;
  /**
   * The end of the current path, if any.
   *
   * @category Movement
   */
  readonly destination: Tile | null;
  /**
   * Whether the player has an egg launcher's menu open.
   *
   * @category Stalls and interfaces
   */
  readonly launcherOpen: boolean;
  /**
   * Whether the player has a destroy confirm open.
   *
   * @category Stalls and interfaces
   */
  readonly destroyConfirmOpen: boolean;
  /**
   * How many interfaces the player has up, open and queued, which take a close each (e.g. Escape) to clear. Only the
   * scroller's hold spawn checks.
   *
   * @category Stalls and interfaces
   */
  readonly interfacesUp: number;
  /**
   * Whether the player is neither walking to operate something nor busy with an activity, e.g. a repair.
   *
   * @category Movement
   */
  readonly idle: boolean;
  /**
   * Whether the clicked action lands on the next tick, e.g. a stock on arrival or food beside a healer. A walk or
   * action sent now is lost, so wait a tick first.
   *
   * @category Movement
   */
  readonly landing: boolean;
  /**
   * The inventory's 28 slots, empty ones null.
   *
   * @category Inventory
   */
  readonly inventory: (ItemKind | null)[];
  /**
   * The splats the player took, oldest first, e.g. the recoil of a wrong-style attack.
   *
   * @category Health
   */
  readonly hitsplats: readonly PlayerHitsplatView[];
  /** @category Health */
  readonly hitpoints: number;
  /**
   * Whether a penance healer's poison is still hitting the player.
   *
   * @category Health
   */
  readonly poisoned: boolean;
  /**
   * Whether combat blocks skillcape emotes and the Uri transform. It does for 15 ticks after a fighter or ranger hits
   * the player or a wrong-style attack recoils, unless a penance has died since. The commorb and pet rock work again on
   * the 8th tick.
   *
   * @example
   * ```ts
   * yield* d.waitUntil(() => !d.me.inCombat);
   * yield* d.stall("strength-cape");
   * ```
   *
   * @category Health
   */
  readonly inCombat: boolean;
  /**
   * Returns how many of the item the inventory holds.
   *
   * @example
   * ```ts
   * if (d.me.count(yield* d.hearCall()) < 2) {
   *   yield* d.stock();
   * }
   * ```
   *
   * @category Inventory
   */
  count(kind: ItemKind): number;
  /**
   * Returns whether the player wears the item.
   *
   * @category Fighting
   */
  wears(kind: ItemKind): boolean;
  /**
   * The stall the worn cape's emote starts, or null without a cape that has one.
   *
   * @category Stalls and interfaces
   */
  readonly capeStall: StallName | null;
  /**
   * Returns whether the player has what the stall needs. The Uri transform needs no item. A wrong PIN stall can't start
   * once the player has entered too many wrong PINs, e.g. `wrong-pin-2x` after two.
   *
   * @example
   * ```ts
   * if (d.me.canStall("herblore-cape")) {
   *   yield* d.stall("herblore-cape");
   * }
   * ```
   *
   * @category Stalls and interfaces
   */
  canStall(name: StallName): boolean;
}
