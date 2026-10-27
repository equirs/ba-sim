import type { Session } from "../session";
import { ITEM_NAMES } from "../sim/items";
import { waveSeconds } from "../sim/schedule";
import type { Tile } from "../sim/tile";
import { required } from "./dom";

/** Shows the wave clock, call, trap and player state, and owns the run and emote buttons. */
export class Hud {
  private readonly clock: HTMLElement;
  private readonly call: HTMLElement;
  private readonly trap: HTMLElement;
  private readonly position: HTMLElement;
  private readonly hovered: HTMLElement;
  private readonly run: HTMLButtonElement;

  constructor(
    root: HTMLElement,
    private readonly session: Session,
  ) {
    this.clock = required(root, "[data-hud=clock]");
    this.call = required(root, "[data-hud=call]");
    this.trap = required(root, "[data-hud=trap]");
    this.position = required(root, "[data-hud=position]");
    this.hovered = required(root, "[data-hud=hovered]");
    this.run = required(root, "[data-hud=run]");
    this.run.addEventListener("click", () => session.input.push({ type: "toggle-run" }));
    required(root, "[data-hud=emote]").addEventListener("click", () => session.input.push({ type: "emote" }));
  }

  update(hoveredTile: Tile | null): void {
    const game = this.session.game;
    const player = game.defender;
    this.clock.textContent = `${waveSeconds(game.ticks).toFixed(1)}s · tick ${game.ticks}`;
    this.call.textContent = ITEM_NAMES[game.call];
    this.trap.textContent = player.repair === null ? `${game.traps.east.charges} / 2` : "repairing";
    this.position.textContent = `(${player.position.x}, ${player.position.y})`;
    this.hovered.textContent = hoveredTile === null ? "–" : `(${hoveredTile.x}, ${hoveredTile.y})`;
    this.run.textContent = player.running ? "Run: on" : "Run: off";
    this.run.setAttribute("aria-pressed", String(player.running));
  }
}
