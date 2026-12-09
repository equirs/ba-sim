import type { ModelHighlight, Rgba } from "../../render/view";
import type { Command, Target, UseOn } from "../../sim/commands/commands";
import type { Game } from "../../sim/game";
import { sceneObjectOf, sceneryAt, type Scenery } from "../../sim/map/scenery";
import type { Player } from "../../sim/player/player";
import type { Tile } from "../../sim/tile";

// the plugin's flash between its hover and interact colors, which it times in client cycles of 20 ms
const CYCLE_MS = 20;
const FLASH_CYCLES = 5;
const FLASH_COLOR: Rgba = { r: 255, g: 255, b: 255, a: 255 };

/** The Interact Highlight plugin's settings for one kind of target. */
export interface HighlightSection {
  readonly showHover: boolean;
  readonly showInteract: boolean;
  readonly hoverColor: Rgba;
  readonly interactColor: Rgba;
}

export interface InteractHighlightOptions {
  readonly npcs: HighlightSection;
  readonly players: HighlightSection;
  readonly objects: HighlightSection;
  readonly items: HighlightSection;
  readonly borderWidth: number;
  readonly feather: number;
}

/** What the player's clicks act on this frame. */
export interface InteractFrame {
  readonly game: Game;
  readonly player: Player;
  /** The frame's clicks, oldest first, which include ones the next tick hasn't applied yet. */
  readonly clicks: readonly Command[];
  readonly destination: Tile | null;
}

/**
 * Tracks the target the player last clicked, as RuneLite's Interact Highlight plugin does. Walking elsewhere, using an
 * inventory item or the item's despawn clears it. So does reaching an object or item, or the interaction with an NPC or
 * player ending.
 */
export class InteractedTarget {
  private game: Game | null = null;
  private lastClick: Command | null = null;
  private clickTick = 0;
  private clickedAt = 0;
  private current: UseOn | null = null;

  get target(): UseOn | null {
    return this.current;
  }

  /** Returns the time since the target was clicked, in ms. */
  sinceClick(now: number): number {
    return now - this.clickedAt;
  }

  /** Applies the frame's clicks and clears a finished target. */
  update({ game, player, clicks, destination }: InteractFrame, now: number): void {
    if (game !== this.game) {
      this.game = game;
      this.current = null;
    }
    const click = clicks.at(-1) ?? null;
    if (click !== null && click !== this.lastClick) {
      this.applyClick(click, game.ticks, now);
    }
    this.lastClick = click;
    const finished =
      this.current !== null && isActor(this.current) ? player.interaction === null : destination === null;
    if ((game.ticks > this.clickTick && finished) || this.despawned(game, player)) {
      this.current = null;
    }
  }

  private applyClick(click: Command, tick: number, now: number): void {
    if (click.type === "interact") {
      this.current = highlightedTarget(click.target, this.game?.layout.scenery);
      this.clickTick = tick;
      this.clickedAt = now;
    } else if (
      click.type === "walk" ||
      click.type === "drop" ||
      click.type === "destroy" ||
      click.type === "use-item"
    ) {
      this.current = null;
    }
  }

  private despawned(game: Game, player: Player): boolean {
    const target = this.current;
    if (target?.kind !== "ground-item") {
      return false;
    }
    return !game.ground.seenAt(target.tile, player, game.ticks).some((stack) => stack.kind === target.item);
  }
}

/** Returns the thing a click's target acts on, without what it does there. */
export function highlightedTarget(target: Target, scenery: readonly Scenery[] = []): UseOn | null {
  switch (target.kind) {
    case "scenery": {
      const object = sceneryAt(scenery, target.tile);
      return object === undefined ? null : sceneObjectOf(object);
    }
    case "use":
      return target.on;
    case "dispenser":
      return { kind: "dispenser" };
    case "healer-dispenser":
      return { kind: "healer-dispenser" };
    case "healer":
      return { kind: "healer", id: target.id };
    case "launcher":
      return { kind: "egg-launcher", tile: target.tile };
    case "hopper":
      return { kind: "egg-hopper", tile: target.tile };
    case "attack":
      return { kind: target.npc, id: target.id };
    case "cast":
      return { kind: target.npc.kind, id: target.npc.id };
    default:
      return target;
  }
}

/** Returns the outlines to draw, the clicked target's over the hovered one's, or none with the plugin off. */
export function interactHighlights(
  hovered: UseOn | null,
  interacted: InteractedTarget,
  options: InteractHighlightOptions | null,
  now: number,
): ModelHighlight[] {
  if (options === null) {
    return [];
  }
  const { borderWidth: width, feather } = options;
  const highlights: ModelHighlight[] = [];
  const clicked = interacted.target;
  if (hovered !== null) {
    const { showHover, showInteract, hoverColor } = sectionOf(hovered, options);
    const isClicked = clicked !== null && sameTarget(hovered, clicked);
    if (showHover && !(isClicked && showInteract)) {
      highlights.push({ target: hovered, color: hoverColor, width, feather });
    }
  }
  if (clicked !== null) {
    const { showInteract, hoverColor, interactColor } = sectionOf(clicked, options);
    if (showInteract) {
      const color = clickColor(hoverColor, interactColor, interacted.sinceClick(now));
      highlights.push({ target: clicked, color, width, feather });
    }
  }
  return highlights;
}

/** Returns a clicked target's color: fading from the hover color to white, then from white to the interact color. */
export function clickColor(hover: Rgba, interact: Rgba, ms: number): Rgba {
  const cycles = Math.floor(ms / CYCLE_MS);
  if (cycles < FLASH_CYCLES) {
    return lerp(hover, FLASH_COLOR, cycles / FLASH_CYCLES);
  }
  return cycles < 2 * FLASH_CYCLES ? lerp(FLASH_COLOR, interact, (cycles - FLASH_CYCLES) / FLASH_CYCLES) : interact;
}

function isActor(target: UseOn): boolean {
  return ["npcs", "players"].includes(sectionKey(target));
}

function sectionKey(target: UseOn): "npcs" | "players" | "objects" | "items" {
  switch (target.kind) {
    case "ground-item":
      return "items";
    case "healer":
    case "runner":
    case "egg-launcher":
    case "fighter":
    case "ranger":
      return "npcs";
    case "player":
      return "players";
    default:
      return "objects";
  }
}

function sectionOf(target: UseOn, options: InteractHighlightOptions): HighlightSection {
  return options[sectionKey(target)];
}

function sameTarget(a: UseOn, b: UseOn): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function lerp(from: Rgba, to: Rgba, t: number): Rgba {
  const channel = (a: number, b: number) => Math.round(a + (b - a) * t);
  return {
    r: channel(from.r, to.r),
    g: channel(from.g, to.g),
    b: channel(from.b, to.b),
    a: channel(from.a, to.a),
  };
}
