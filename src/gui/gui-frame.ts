import type { FrameRate } from "../engine/frame-loop";
import type { Point } from "../render/camera";
import type { ActorAnchor, OverheadNpc, PlayerAnchor } from "../render/view";
import type { Command } from "../sim/commands/commands";
import type { SelectedSpell } from "../sim/commands/spells";
import type { Game } from "../sim/game";
import type { ItemKind } from "../sim/items/items";
import type { Player } from "../sim/player/player";
import type { Seat } from "../sim/player/scroll-order";
import type { Tile } from "../sim/tile";
import type { MenuOption } from "../ui/menus/menu-options";
import type { VisualMetronomeView } from "../metronome/metronomes";
import type { InventoryGridOptions } from "./overlays/inventory-grid";
import type { InventoryTagsView } from "./overlays/inventory-tags";
import type { BuffOverlayOptions } from "./overlays/plugin-overlays";

type Slots = readonly (ItemKind | null)[];

/** What a click on the interface acts on: the inventory as shown, and the seat played. */
export interface InterfaceClick {
  /** The game, whose launchers' counts the egg launcher's menu shows. */
  readonly game: Game;
  readonly slots: Slots;
  readonly shift: boolean;
  readonly seat: Seat;
  /** The slot of the item selected to use on something. */
  readonly selectedSlot: number | null;
  /** The spell selected to cast on an item. */
  readonly selectedSpell: SelectedSpell | null;
  /** The player played, whose worn equipment and combat options the tabs show. */
  readonly player: Player;
  /** The clicks made for the next tick so far, whose prayers show lit. */
  readonly clicks: readonly Command[];
  /** Turns the camera to face the yaw, as the compass's options do. */
  readonly look: (yaw: number) => void;
}

/** The player a replayed click is shown for. */
export type ReplayClick = Pick<InterfaceClick, "game" | "slots" | "seat" | "player">;

/** What the interface shows this frame. */
export interface GuiFrame {
  readonly game: Game;
  readonly player: Player;
  /** The player's name on the chatbox's input line, which stands in for an account's. */
  readonly name: string;
  /** The text typed in the chatbox so far. */
  readonly typed: string;
  readonly seat: Seat;
  /** How far the current tick has advanced, from 0 to 1. */
  readonly progress: number;
  readonly msSinceTick: number;
  readonly slots: Slots;
  /** The slot of the item selected to use on something. */
  readonly selectedSlot: number | null;
  /** The spell selected to cast on an item. */
  readonly selectedSpell: SelectedSpell | null;
  /** The clicks made for the next tick so far, live or replayed. */
  readonly clicks: readonly Command[];
  readonly pointer: Point | null;
  /** The options under the pointer, the left-click one first. */
  readonly options: readonly MenuOption[];
  /** The camera's turn in radians, clockwise from north looking down, which turns the minimap. */
  readonly yaw: number;
  readonly destination: Tile | null;
  /** Where the penance in sight draw their health bars and hitsplats. */
  readonly npcAnchors: ReadonlyMap<OverheadNpc, ActorAnchor>;
  /** Where the players draw their overhead chat. */
  readonly playerAnchors: ReadonlyMap<Player, PlayerAnchor>;
  /** Visual Metronome's box, while it shows. */
  readonly visualMetronome: VisualMetronomeView | null;
  /** The Inventory Grid plugin's settings, or null while it's off. */
  readonly inventoryGrid: InventoryGridOptions | null;
  /** The Inventory Tags plugin's tags and settings, or null while it's off. */
  readonly inventoryTags: InventoryTagsView | null;
  readonly buffs: BuffOverlayOptions;
  /** The frame rate FPS Control shows, or null while it shows none. */
  readonly frameRate: FrameRate | null;
}
