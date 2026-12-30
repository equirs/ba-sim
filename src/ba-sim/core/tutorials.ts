// The tutorials scripts show, as the "ba-sim" module types them.

import type { Role, Slot, Tile, TrapName } from "./game-terms";
import type { ItemKind } from "./items";
import type { CombatKind } from "./npc-views";

/**
 * What a slide needs of a wave to show in it, each written as its field in the Conditions panel takes it.
 *
 * @category Tutorials
 */
export interface TutorialConditions {
  /** E.g. "e, e". */
  readonly runnerMovements?: string;
  /** E.g. "c1d h". */
  readonly healerLures?: string;
  readonly healerRoam?: "random" | "stay" | "narnia";
  /** The calls to force per role, e.g. `{ defender: "t, c" }`. */
  readonly calls?: Partial<Record<Role, string>>;
  /** Parameter values for the preset's scripts by seat, e.g. `{ collector: { idle: true } }`. */
  readonly params?: Readonly<Record<string, Readonly<Record<string, number | boolean | Tile>>>>;
}

/**
 * Something a tutorial points at. NPCs are named by the ids of the script's views.
 *
 * @category Tutorials
 */
export type TutorialTarget =
  | { readonly kind: "tile"; readonly tile: Tile }
  /** The item in your inventory, while its tab is open. */
  | { readonly kind: "item"; readonly item: ItemKind }
  | { readonly kind: "player"; readonly slot: Slot }
  | { readonly kind: "runner" | "healer" | CombatKind; readonly id: number }
  | { readonly kind: "trap"; readonly trap: TrapName }
  | { readonly kind: "launcher" | "hopper"; readonly tile: Tile }
  | { readonly kind: "dispenser" | "healer-dispenser" | "attacker-dispenser" | "converter" };

/**
 * An outline around a target, with an arrow from the label if there is one.
 *
 * @category Tutorials
 */
export interface TutorialPoint {
  readonly at: TutorialTarget;
  readonly label?: string;
  /** CSS hex, e.g. "#ff4d4d", and yellow by default. */
  readonly color?: string;
}

/**
 * Where a tutorial's text shows: at the top of the game view, or at its upper or lower left to keep the tiles it points
 * at clear. The tip shows at the lower left, or at the upper left if the text is at the lower left.
 *
 * @category Tutorials
 */
export type TutorialAnchor = "top" | "left" | "bottom-left";

/**
 * How a tutorial shows over the game.
 *
 * @category Tutorials
 */
export interface TutorialOptions {
  /** How many ticks it shows for, from the last finished one, or from tick 1 before the wave starts. 3 by default. */
  readonly ticks?: number;
  /** Whether the game dims behind the tutorial, except at its points. */
  readonly dim?: boolean;
  /** `"top"` by default. */
  readonly anchor?: TutorialAnchor;
  readonly points?: readonly TutorialPoint[];
  /** A tile whose line of sight shows in red, in place of the one marked in the game view. */
  readonly los?: Tile;
}

/**
 * A tutorial's text, which the tutorial browser also lists, and how it shows over the game.
 *
 * @category Tutorials
 */
export interface TutorialSlide extends TutorialOptions {
  readonly title: string;
  /**
   * The text, with a blank line between paragraphs. Write a link that opens in a new tab as `[text](https://...)`, e.g.
   * to credit the strat's creator, and bold text as `**text**`.
   */
  readonly body: string;
  /** A side note, which shows on its own card on the left. It takes links and bold text too. */
  readonly tip?: string;
  /**
   * Fills in the conditions that the browser's "Show in sim" searches for a seed with. Use it if few waves show the
   * slide.
   */
  readonly conditions?: TutorialConditions;
  /** Keeps the slide out of the tutorial browser, e.g. for a note on which wave shows the real tutorial. */
  readonly simOnly?: boolean;
}
