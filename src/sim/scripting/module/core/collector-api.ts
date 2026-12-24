import type { Clicks } from "./clicks";
import type { Command } from "./commands";
import type { AttackStyle } from "./game-terms";
import type { EggItem } from "./items";
import type { PlayerApi, ScriptSteps } from "./player-api";
import type { PlayerView } from "./player-view";

/**
 * What a collector script can see and do: the player API, plus the collection bag and the converter.
 *
 * @category Basic actions
 */
export interface CollectorApi extends PlayerApi {
  /** @category Game and player */
  readonly me: CollectorView;
  /** @category Sending clicks */
  readonly clicks: CollectorClicks;
  /** @category Game and player */
  readonly heard: EggItem | null;
  /** @category Game and player */
  readonly toTell: AttackStyle | null;
  /** @category Waiting */
  hearCall(): ScriptSteps<EggItem>;
}

/**
 * The clicks any role can send, plus the ones for the collection bag and the converter.
 *
 * @category Basic actions
 */
export interface CollectorClicks extends Clicks {
  /**
   * Returns a click on the collection bag, which moves its eggs into the inventory.
   *
   * @category Eggs and cannon
   */
  emptyBag(): Command;
  /**
   * Returns a click that walks to the collector converter and converts the eggs held.
   *
   * @category Eggs and cannon
   */
  convertEggs(): Command;
}

/**
 * What a collector script sees of its own player: what any role sees, plus their collection bag.
 *
 * @category Reading game state
 */
export interface CollectorView extends PlayerView {
  /**
   * The eggs in the collection bag.
   *
   * @category Inventory
   */
  readonly bagEggs: number;
}
