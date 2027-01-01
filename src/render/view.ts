import type { CombatNpc } from "../sim/penance/combat-npcs/combat-npc";
import type { Command, SceneObject, TrapName, UseOn } from "../sim/commands/commands";
import type { Game } from "../sim/game";
import type { Healer } from "../sim/penance/healers/healer";
import type { HealerCode } from "../scripting/script-info";
import type { Seat } from "../sim/player/scroll-order";
import type { Player } from "../sim/player/player";
import type { Runner } from "../sim/penance/runners/runner";
import type { MovementPreview } from "../sim/player/prediction";
import type { SightLines } from "../markers/los-marker";
import type { TileMarker } from "../markers/tile-markers";
import type { Tile } from "../sim/tile";
import type { Point } from "./camera";
import type { ChunkLines } from "./chunk-lines";
import type { TileIndicatorOptions, TileStyle } from "./tile-indicators";
import type { MetronomeOptions } from "../metronome/metronomes";

/** What a healer's label shows: nothing, its spawn order, or its spawn time. */
export type NpcLabel = "none" | "index" | "spawn";

/** The client's resizable interface layouts. */
export type ClientLayout = "classic" | "modern";

/** How Opponent Information labels its health bar. */
export type OpponentHitpointsStyle = "hitpoints" | "percentage" | "both";

/**
 * Whom Orb Hider hides its checked orbs from: every role but the attacker, every role, or no one with the plugin off.
 */
export type HideOrbs = "non-attacker" | "all" | "none";

/**
 * The client's NPC 'Attack' options setting, or "role" to show it left-click to attackers and hide it from the rest.
 */
export type NpcAttackOptions = "role" | "left-click" | "right-click" | "hidden";

/** Toggles from the settings panel for how the views draw and turn, shared by every view. */
export interface DisplayOptions {
  clientLayout: ClientLayout;
  /** Whether the 2D view's interface uses Jagex's art once it loads, which the 3D view's always does. */
  flatClientGui: boolean;
  /** Whether the modern layout's side panel has the client's steel border instead of its stone one. */
  steelPanelBorder: boolean;
  /** Whether the inventory outlines food that matches the call. */
  highlightCalledFood: boolean;
  /** Whether the horn's Tell option for the player's own call is green in menus, like BA Call Highlight. */
  highlightCallOption: boolean;
  /** Whether an attacker sees the called melee style in the combat tab and the called arrows outlined. */
  highlightAttackStyle: boolean;
  /** Whether runners show their timers. */
  showRunnerState: boolean;
  /** Whether runners show when they'll eat the food they target, colored by the crash. */
  showRunnerEatTimes: boolean;
  /** Whether runners show a line along their path to where they are heading. */
  showRunnerTargetLines: boolean;
  /** Whether a trap's tile is outlined once it has lost charges. */
  outlineDamagedTraps: boolean;
  npcAttackOptions: NpcAttackOptions;
  /** Menu Entry Swaps: whether the collector horn's Tell-defensive is above Use. */
  swapCollectorDefensive: boolean;
  /** Menu Entry Swaps: whether the collection bag's Empty, Nuff's Study and the Book of Egg's Preach left-click. */
  swapBagEmpty: boolean;
  swapNuffsStudy: boolean;
  swapBookPreach: boolean;
  /** Whether the healer's spellbook lists Low Level Alchemy first. */
  lowAlchFirst: boolean;
  /** Whether the role interface shows the wave time after the wave, e.g. "Wave 7 / 75.0". */
  showWaveTimer: boolean;
  /** Whether the role interface shows the time to the next call change in place of the partner's role. */
  showCallTimer: boolean;
  /** Whether game messages start with their wave time. */
  showMessageTimes: boolean;
  /** Whether the marked LOS and its menu option show. */
  showMarkedLos: boolean;
  showHopperEggs: boolean;
  /** Whether the collection bag's icon shows the eggs it holds by color. */
  showBagEggs: boolean;
  /** Whether the viewer's head shows the ticks until they can fire another egg, like Attack Timer. */
  showCannonShotTicks: boolean;
  /** Whether the scroller's head shows the wave time their stall ends, as the side panel writes it. */
  showStallEndTime: boolean;
  hideOrbs: HideOrbs;
  hideHitpointsOrb: boolean;
  hidePrayerOrb: boolean;
  hideRunOrb: boolean;
  hideSpecOrb: boolean;
  hideXpOrb: boolean;
  /** Whether a collector's Take line for the called egg takes the egg's color. */
  highlightCalledEgg: boolean;
  /** Whether Take lines of one kind of item merge, e.g. "Take Red egg x 2". */
  collapseGroundItems: boolean;
  /** Whether tile markers, scripts' marks and the marker menu options show. */
  showGroundMarkers: boolean;
  /** Whether penance NPCs' true tiles are outlined, like RuneLite's NPC Indicators option. */
  showNpcTrueTiles: boolean;
  healerLabel: NpcLabel;
  combatLabel: NpcLabel;
  /** Whether ground items show any counts, i.e. the Ground Items plugin is on. */
  labelGroundItems: boolean;
  /** Whether the defender sees each tile's good and bad food counts. */
  labelDefenderFood: boolean;
  /** Whether the collector sees each tile's egg counts. */
  labelCollectorEggs: boolean;
  /** Whether a tile with a single item gets a food or egg label too. */
  labelSingleItems: boolean;
  /** When the 8x8 chunk lines show, like the World Location plugin's Chunk Lines. */
  chunkLines: ChunkLines;
  /** Whether healers show how much poisoned food they have eaten. */
  showPoisonCounts: boolean;
  /** Whether healers show the wave time their poison kills them at. */
  showHealerDeathTimes: boolean;
  /** Whether menu lines on a healer show its health as the name's color, and the other healer toggles' info. */
  showHealerMenuInfo: boolean;
  /** Whether a player in the healer seat sees the healer code overlay. */
  showHealerCodes: boolean;
  /** Whether the overlay colors each healer by whether its foods are owed, done or missed. */
  colorHealerCodes: boolean;
  /** Whether the overlay changes to a code's alternate once that's played, e.g. on a bad yolo. */
  swapHealerCodes: boolean;
  /** A healer code typed in the settings, which the overlay shows over the script's when it isn't blank. */
  healerCodeText: string;
  /** The codes of the healer scripts the wave plays with, by seat. */
  scriptHealerCodes: Partial<Record<Seat, HealerCode>>;
  /** Whether the chatbox and side panel let the game show through, like the client's settings of those names. */
  transparentChatbox: boolean;
  /** Whether clicks on a transparent chatbox's messages reach the game, which the client also offers. */
  clickThroughChatbox: boolean;
  /** Whether the mouse wheel over the chat scrolls it, as in the client, instead of zooming the camera. */
  scrollChatWithWheel: boolean;
  transparentSidePanel: boolean;
  /** Whether the 3D view leaves out ground decorations, like RuneLite's Low Detail plugin. */
  lowDetail: boolean;
  /** Whether Entity Hider hides dying fighters and rangers. */
  hideDeadNpcs: boolean;
  /** Whether npcs and players beyond your render distance show, which the client wouldn't draw. */
  showOutOfRender: boolean;
  /** Whether those show faded. */
  fadeOutOfRender: boolean;
  showAttackTimer: boolean;
  /** Whether Attack Timer counts the ticks lost once the weapon was ready. */
  showLostAttackTicks: boolean;
  showOpponentInfo: boolean;
  showXpDrops: boolean;
  /** Whether XP drops show each tick's damage instead of the experience, which the sim knows exactly. */
  showXpDropDamage: boolean;
  opponentHitpointsStyle: OpponentHitpointsStyle;
  /** Whether RuneLite's Anti Drag plugin is on, which lengthens the inventory drag delay. */
  antiDrag: boolean;
  /** The Anti Drag delay in client cycles of 20 ms. */
  dragDelay: number;
  /**
   * The round trip to the server in milliseconds, which makes clicks this close to the next tick apply a tick later.
   */
  ping: number;
  metronomes: MetronomeOptions;
  /** Whether Anti Drag applies only while shift is held. */
  dragOnShiftOnly: boolean;
  /** Whether holding control drops the delay back to the client's, without "On shift only". */
  dragDisableOnCtrl: boolean;
  /** The right-click menu's opacity from 0 to 255, like Interface Styles' Menu alpha. Its text stays opaque. */
  menuAlpha: number;
  /**
   * Whether ctrl held on a click inverts run for that path, as in the client. Off keeps the timeline's ctrl keys safe.
   */
  ctrlClickRun: boolean;
  /** Whether the chatbox scrollbar is on its left, like the client's Chatbox scrollbar position setting. */
  chatScrollbarLeft: boolean;
  /** Whether a box under the cursor names the left-click option, like RuneLite's Mouse Tooltips plugin. */
  mouseTooltips: boolean;
  /** Whether the role interface shows the partner's call the moment it changes and never whitens the own call. */
  callAlwaysVisible: boolean;
  /** Whether the 3D camera turns the other way, like RuneLite's Camera plugin option. */
  invertYaw: boolean;
  invertPitch: boolean;
  /** Whether the 3D camera zooms in further, like the Camera plugin's Expand inner zoom limit. */
  expandInnerZoom: boolean;
  /** Whether the 3D camera tilts from the horizon to straight down, like the Camera plugin's Expand pitch limit. */
  expandPitch: boolean;
  /** How fast dragging and the arrow keys turn the 3D camera, 1 for the client's own speed. */
  cameraSpeed: number;
  /** How far each mouse wheel notch zooms the 3D camera, 25 in the client. */
  zoomSpeed: number;
  /** The shade of tiles in the marked LOS, as "#rrggbb". */
  losColor: string;
}

/** A color with each channel from 0 to 255. */
export interface Rgba {
  readonly r: number;
  readonly g: number;
  readonly b: number;
  readonly a: number;
}

/** An outline around a target's model, like RuneLite's Interact Highlight plugin draws. */
export interface ModelHighlight {
  readonly target: UseOn;
  readonly color: Rgba;
  /** How far the outline reaches from the model, in pixels. */
  readonly width: number;
  /** How much of the outline fades toward its outer edge, from 0 to 4. */
  readonly feather: number;
}

/** A marked object's hull, clickbox or footprint, as RuneLite's Object Markers draws it. */
export interface MarkedShape {
  readonly target: UseOn;
  readonly style: "hull" | "clickbox" | "tile";
  /** The tiles the object stands on, which the tile style outlines. */
  readonly footprint: Footprint;
  readonly border: Rgba;
  readonly fill: Rgba;
  /** The border's width in pixels. */
  readonly width: number;
}

export interface Footprint {
  /** The south-west tile. */
  readonly tile: Tile;
  readonly width: number;
  readonly height: number;
}

/** The camera turn the held keys ask for, from -1 to 1 on each axis. */
export interface CameraTurn {
  /** Positive turns clockwise, looking down. */
  readonly yaw: number;
  /** Positive tilts toward looking straight down. */
  readonly pitch: number;
}

export interface Frame {
  readonly game: Game;
  /** The player you play, whom the camera follows. */
  readonly player: Player;
  /** How far the current tick has advanced, from 0 to 1. */
  readonly progress: number;
  /** Whether the sim's clock is running. */
  readonly playing: boolean;
  /** The player's coming movement, including clicks the next tick hasn't applied yet. */
  readonly preview: MovementPreview;
  readonly hoveredTile: Tile | null;
  /** The tiles the script editor points at, e.g. a `tile(x, y)` under its pointer or cursor. */
  readonly editorTiles: readonly Tile[];
  /** The ground markers to draw, including the tiles scripts have marked. */
  readonly markers: readonly TileMarker[];
  /** The tiles an NPC on the LOS-marked tile can see, if one is marked in this region. */
  readonly sightLines: SightLines | null;
  /** The outlines to draw, in order. */
  readonly highlights: readonly ModelHighlight[];
  /** The shapes of marked objects to draw over the scene, in order. */
  readonly objectMarkers: readonly MarkedShape[];
  /** The Tile Indicators settings, or null while the plugin is off. */
  readonly tileIndicators: TileIndicatorOptions | null;
  /** The Path Markers tile style, or null while the plugin is off. */
  readonly pathMarkers: TileStyle | null;
  readonly cameraTurn: CameraTurn;
}

/** A penance NPC, which shows a health bar and hitsplats overhead. */
export type OverheadNpc = Runner | Healer | CombatNpc;

/** Where the client draws an actor's overhead graphics, in canvas pixels. */
export interface ActorAnchor {
  /** Above the actor's model, for its health bar. */
  readonly head: Point;
  /** At the top of its model, for its overhead text. */
  readonly top: Point;
  /** Halfway up its model, for its hitsplats. */
  readonly middle: Point;
}

/** Where a player's overhead graphics go, and the point plugins like Attack Timer draw above their head. */
export interface PlayerAnchor extends ActorAnchor {
  /** 220 fine units up: a player's logical height of 200, plus Attack Timer's 20. */
  readonly aboveHead: Point;
}

/** Something under the pointer that a click can act on. */
export type ClickTarget =
  | { readonly kind: "ground-items"; readonly tile: Tile }
  | { readonly kind: "dispenser" }
  | { readonly kind: "healer-dispenser" }
  | { readonly kind: "healer"; readonly id: number }
  | { readonly kind: "trap"; readonly trap: TrapName }
  | { readonly kind: "runner"; readonly id: number }
  | { readonly kind: "launcher"; readonly tile: Tile }
  /** The NPC on top of a launcher, which can only be examined. */
  | { readonly kind: "launcher-npc"; readonly tile: Tile }
  | { readonly kind: "hopper"; readonly tile: Tile }
  | { readonly kind: "converter" }
  | { readonly kind: "attacker-dispenser" }
  | { readonly kind: "fighter" | "ranger"; readonly id: number }
  /** A player, by their place in the game's participants. */
  | { readonly kind: "player"; readonly index: number }
  | SceneObject;

/** Who is clicking, and what counts as a target. */
export interface TargetQuery {
  /** The player clicking, whose client decides how a stack of NPCs lists. */
  readonly player: Player;
}

/** Something a tutorial can outline in the scene. */
export type OutlineTarget = UseOn | { readonly kind: "tile"; readonly tile: Tile };

/** A way of drawing the game onto its own canvas, e.g. top-down 2D or 3D. */
export interface GameView {
  readonly canvas: HTMLCanvasElement;
  render(frame: Frame): void;
  /** Returns the tile under a point in canvas pixels, if any. */
  tileAt(point: Point): Tile | null;
  /** Returns what the clicks at a point in canvas pixels can act on, top menu option first. */
  targetsAt(point: Point, game: Game, query: TargetQuery): ClickTarget[];
  /** Returns where the penance in the player's view draw their overhead graphics. */
  npcAnchors(game: Game, player: Player, progress: number): ReadonlyMap<OverheadNpc, ActorAnchor>;
  /** Returns where the players draw their overhead text, e.g. a horn call. */
  playerAnchors(game: Game, progress: number): ReadonlyMap<Player, PlayerAnchor>;
  /** Returns where a click for a walk or interaction would land in canvas pixels, or null when it is out of view. */
  clickPoint(command: Command, game: Game): Point | null;
  /**
   * Returns the target's outline in canvas pixels, which can lie out of view, or null when the view doesn't draw it
   * (e.g. a dead NPC).
   */
  targetOutline(target: OutlineTarget, frame: Pick<Frame, "game" | "player" | "progress">): Point[] | null;
  /** Zooms by mouse wheel notches, in when positive. */
  zoom(notches: number): void;
  /** Resizes the scene by a factor, e.g. 2 as two fingers spread to twice their distance. */
  magnify(factor: number): void;
  /** Moves the camera by a drag in canvas pixels, which turns the 3D one and pans the top-down one. */
  dragCamera(dx: number, dy: number): void;
  /** Returns the camera's turn in radians, clockwise from north looking down. */
  cameraYaw(): number;
  /** Turns the camera to the yaw at once, in radians clockwise from north, keeping its pitch. */
  faceYaw(yaw: number): void;
  setShown(shown: boolean): void;
}
