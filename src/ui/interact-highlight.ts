import type { ModelHighlight, Rgba } from "../render/view";
import type { Command, Target } from "../sim/commands";
import type { Game } from "../sim/game";
import { sameTile, type Tile } from "../sim/tile";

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
  readonly objects: HighlightSection;
  readonly items: HighlightSection;
  readonly borderWidth: number;
  readonly feather: number;
}

/**
 * Tracks the target the player last clicked, as RuneLite's Interact Highlight plugin does. Reaching the destination,
 * walking elsewhere, using an inventory item or the item's despawn clears it.
 */
export class InteractedTarget {
  private game: Game | null = null;
  private lastClick: Command | null = null;
  private clickTick = 0;
  private clickedAt = 0;
  private current: Target | null = null;

  get target(): Target | null {
    return this.current;
  }

  /** Returns the time since the target was clicked, in ms. */
  sinceClick(now: number): number {
    return now - this.clickedAt;
  }

  /** Applies the frame's clicks, oldest first, which include ones the next tick hasn't applied yet. */
  update(game: Game, clicks: readonly Command[], destination: Tile | null, now: number): void {
    if (game !== this.game) {
      this.game = game;
      this.current = null;
    }
    const click = clicks.at(-1) ?? null;
    if (click !== null && click !== this.lastClick) {
      this.applyClick(click, game.ticks, now);
    }
    this.lastClick = click;
    if ((game.ticks > this.clickTick && destination === null) || this.despawned(game)) {
      this.current = null;
    }
  }

  private applyClick(click: Command, tick: number, now: number): void {
    if (click.type === "interact") {
      this.current = click.target;
      this.clickTick = tick;
      this.clickedAt = now;
    } else if (click.type === "walk" || click.type === "drop" || click.type === "destroy") {
      this.current = null;
    }
  }

  private despawned(game: Game): boolean {
    const target = this.current;
    return target?.kind === "ground-item" && !game.ground.at(target.tile).some((stack) => stack.kind === target.item);
  }
}

/** Returns the outlines to draw, the clicked target's over the hovered one's, or none with the plugin off. */
export function interactHighlights(
  hovered: Target | null,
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

function sectionOf(target: Target, options: InteractHighlightOptions): HighlightSection {
  return target.kind === "ground-item" ? options.items : options.objects;
}

function sameTarget(a: Target, b: Target): boolean {
  if (a.kind === "ground-item") {
    return b.kind === "ground-item" && a.item === b.item && sameTile(a.tile, b.tile);
  }
  return a.kind === "trap" ? b.kind === "trap" && a.trap === b.trap : a.kind === b.kind;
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
