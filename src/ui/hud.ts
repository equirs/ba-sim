import type { Timeline } from "../timeline";
import type { Game } from "../sim/game";
import { ITEM_NAMES } from "../sim/items";
import { waveSeconds } from "../sim/schedule";
import type { Tile } from "../sim/tile";
import { required } from "./dom";

/** Shows the wave clock, call, trap and player state, and owns the run and emote buttons. */
export class Hud {
  private readonly clock: HTMLElement;
  private readonly call: HTMLElement;
  private readonly trap: HTMLElement;
  private readonly runners: HTMLElement;
  private readonly position: HTMLElement;
  private readonly hovered: HTMLElement;
  private readonly run: HTMLButtonElement;

  constructor(
    root: HTMLElement,
    private readonly timeline: Timeline,
  ) {
    this.clock = required(root, "[data-hud=clock]");
    this.call = required(root, "[data-hud=call]");
    this.trap = required(root, "[data-hud=trap]");
    this.runners = required(root, "[data-hud=runners]");
    this.position = required(root, "[data-hud=position]");
    this.hovered = required(root, "[data-hud=hovered]");
    this.run = required(root, "[data-hud=run]");
    this.run.addEventListener("click", () => timeline.push({ type: "toggle-run" }));
    required(root, "[data-hud=emote]").addEventListener("click", () => timeline.push({ type: "emote" }));
  }

  update(hoveredTile: Tile | null): void {
    const game = this.timeline.game;
    const player = game.defender;
    this.clock.textContent = `${waveSeconds(game.ticks).toFixed(1)}s · tick ${game.ticks}`;
    this.call.textContent = ITEM_NAMES[game.call];
    const repairing = player.activity?.kind === "repair";
    this.trap.textContent = repairing ? "repairing" : `${game.traps.east.charges} / 2`;
    this.runners.textContent = runnerSummary(game);
    this.position.textContent = `(${player.position.x}, ${player.position.y})`;
    this.hovered.textContent = hoveredTile === null ? "–" : `(${hoveredTile.x}, ${hoveredTile.y})`;
    this.run.textContent = player.running ? "Run: on" : "Run: off";
    this.run.setAttribute("aria-pressed", String(player.running));
  }
}

function runnerSummary(game: Game): string {
  const { killed, escaped, allDeadTick, counts } = game.runners;
  if (allDeadTick !== null) {
    return `all dead at ${waveSeconds(allDeadTick).toFixed(1)}s`;
  }
  const escapes = escaped > 0 ? ` · ${escaped} escaped` : "";
  return `${killed} / ${counts.total} killed${escapes}`;
}
