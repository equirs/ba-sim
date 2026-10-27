import { TICK_MS } from "../engine/tick-clock";
import type { Game } from "../sim/game";

/** Shows the wave clock and player state, and owns the run toggle. */
export class Hud {
  private readonly clock: HTMLElement;
  private readonly position: HTMLElement;
  private readonly hovered: HTMLElement;
  private readonly run: HTMLButtonElement;

  constructor(
    root: HTMLElement,
    private readonly game: Game,
  ) {
    this.clock = required(root, "[data-hud=clock]");
    this.position = required(root, "[data-hud=position]");
    this.hovered = required(root, "[data-hud=hovered]");
    this.run = required(root, "[data-hud=run]");
    this.run.addEventListener("click", () => game.queue({ type: "toggle-run" }));
  }

  update(hoveredTile: { x: number; y: number } | null): void {
    const { player, ticks } = this.game;
    const seconds = ((ticks * TICK_MS) / 1000).toFixed(1);
    this.clock.textContent = `Tick ${ticks} · ${seconds}s`;
    this.position.textContent = `(${player.position.x}, ${player.position.y})`;
    this.hovered.textContent = hoveredTile === null ? "–" : `(${hoveredTile.x}, ${hoveredTile.y})`;
    this.run.textContent = player.running ? "Run: on" : "Run: off";
    this.run.setAttribute("aria-pressed", String(player.running));
  }
}

function required<T extends HTMLElement>(root: HTMLElement, selector: string): T {
  const element = root.querySelector<T>(selector);
  if (element === null) {
    throw new Error(`missing HUD element ${selector}`);
  }
  return element;
}
