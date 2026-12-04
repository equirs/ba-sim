import { heardItem } from "../sim/wave/horn-calls";
import type { EggColor } from "../sim/cannon/cannon";
import type { EggAim } from "../sim/cannon/egg-targets";
import type { DisplayOptions } from "../render/view";
import type { Timeline } from "../timeline";
import type { Game } from "../sim/game";
import { ITEM_NAMES } from "../sim/items/items";
import type { Player } from "../sim/player/player";
import type { ScrollerInterfaces } from "../sim/wave/scroller-interfaces";
import type { StallName } from "../sim/wave/stalls";
import { waveSeconds } from "../sim/wave/schedule";
import { SEAT_ROLES } from "../sim/player/scroll-order";
import type { Tile } from "../sim/tile";
import { required } from "./dom";
import { fillStallPicker, stallLabel } from "./setup/stall-picker";

const NO_CALL = "–";
const NOT_SPAWNING = "off";

/**
 * Shows the wave clock, the seat's call and tile, the rows for the seat's role (e.g. the trap for a defender), and owns
 * the run, emote and stall buttons.
 */
export class Hud {
  private readonly clock: HTMLElement;
  private readonly call: HTMLElement;
  private readonly stall: HTMLElement;
  private readonly interfaceDots: readonly HTMLElement[];
  private readonly nextCheck: HTMLElement;
  private readonly trap: HTMLElement;
  private readonly runners: HTMLElement;
  private readonly healers: HTMLElement;
  private readonly roleRows: readonly HTMLElement[];
  private readonly position: HTMLElement;
  private readonly hovered: HTMLElement;
  private readonly run: HTMLButtonElement;
  private readonly stallControls: HTMLElement;
  private readonly launcher: HTMLElement;
  private readonly fireButtons: readonly HTMLButtonElement[];
  /** Whether the client's interface draws the launcher's menu, which replaces the buttons. */
  clientLauncher = false;

  constructor(
    root: HTMLElement,
    private readonly timeline: Timeline,
    private readonly display: DisplayOptions,
  ) {
    this.clock = required(root, "[data-hud=clock]");
    this.call = required(root, "[data-hud=call]");
    this.stall = required(root, "[data-hud=stall]");
    this.interfaceDots = [...required(root, "[data-hud=interfaces]").children] as HTMLElement[];
    this.nextCheck = required(root, "[data-hud=next-check]");
    this.trap = required(root, "[data-hud=trap]");
    this.runners = required(root, "[data-hud=runners]");
    this.healers = required(root, "[data-hud=healers]");
    this.roleRows = [...root.querySelectorAll<HTMLElement>("[data-hud-role]")];
    this.position = required(root, "[data-hud=position]");
    this.hovered = required(root, "[data-hud=hovered]");
    this.run = required(root, "[data-hud=run]");
    this.run.addEventListener("click", () => timeline.push({ type: "toggle-run" }));
    required(root, "[data-hud=emote]").addEventListener("click", () => timeline.push({ type: "emote" }));
    const stallPick = required<HTMLSelectElement>(root, "[data-hud=stall-pick]");
    fillStallPicker(stallPick);
    const stallButton = required(root, "[data-hud=stall-button]");
    stallButton.addEventListener("click", () => timeline.push({ type: "stall", stall: stallPick.value as StallName }));
    this.stallControls = required(root, "[data-hud=stall-controls]");
    this.launcher = required(root, "[data-hud=launcher]");
    this.fireButtons = [...root.querySelectorAll<HTMLButtonElement>("[data-fire]")];
    for (const button of this.fireButtons) {
      const [egg, at] = button.dataset.fire!.split(" ") as [EggColor, EggAim];
      button.addEventListener("click", () => timeline.push({ type: "fire", egg, at }));
    }
  }

  update(hoveredTile: Tile | null): void {
    const { game, player } = this.timeline;
    this.clock.textContent = `${waveSeconds(game.ticks).toFixed(1)}s · tick ${game.ticks}`;
    this.call.textContent = callText(game, player, this.display.callAlwaysVisible);
    this.stall.textContent = stallText(game);
    const dots = interfaceDots(game.schedule.interfaces);
    this.interfaceDots.forEach((dot, i) => {
      const state = dots[i] ?? "empty";
      dot.dataset.state = state;
      dot.title = DOT_TITLES[state];
    });
    this.nextCheck.textContent = nextCheckText(game);
    const repairing = player.activity?.kind === "repair";
    this.trap.textContent = repairing ? "repairing" : `${game.traps.east.charges} / 2`;
    this.runners.textContent = runnerSummary(game);
    this.healers.textContent = healerSummary(game);
    const role = SEAT_ROLES[this.timeline.seat];
    this.roleRows.forEach((row) => (row.hidden = row.dataset.hudRole !== role));
    this.position.textContent = `(${player.position.x}, ${player.position.y})`;
    this.hovered.textContent = hoveredTile === null ? "–" : `(${hoveredTile.x}, ${hoveredTile.y})`;
    this.run.textContent = player.running ? "Run: on" : "Run: off";
    this.run.setAttribute("aria-pressed", String(player.running));
    this.stallControls.hidden = this.timeline.seat === "defender";
    this.launcher.hidden = player.launcher === null || this.clientLauncher;
    for (const button of this.fireButtons) {
      const [egg, at] = button.dataset.fire!.split(" ") as [EggColor, EggAim];
      const name = `${egg.charAt(0).toUpperCase()}${egg.slice(1)}`;
      button.textContent = `${name} (${game.cannon.count(egg)}): ${at}`;
    }
  }
}

/** Returns what the player's partner told them by horn as the panel writes it, or a dash before they call. */
export function callText(game: Game, player: Player, instant = false): string {
  const food = heardItem(game, player, instant);
  return food === null ? NO_CALL : ITEM_NAMES[food];
}

/** Returns the scroller's current stall and the wave time it ends. */
export function stallText(game: Game): string {
  const end = stallEndText(game);
  return game.scrollerStall === null || end === null ? NO_CALL : `${stallLabel(game.scrollerStall)}, ends ${end}`;
}

/** Returns the wave time the scroller's current stall ends (e.g. "42.0s"), or null while they don't stall. */
export function stallEndText({ scrollerStall, schedule, ticks }: Game): string | null {
  if (scrollerStall === null || !schedule.isStalled(ticks)) {
    return null;
  }
  return `${waveSeconds(schedule.stallEndsOn).toFixed(1)}s`;
}

/** How the Interfaces row draws one of the scroller's interfaces. */
export type InterfaceDot = "empty" | "open" | "queued" | "guaranteed";

const DOT_TITLES: Readonly<Record<InterfaceDot, string>> = {
  empty: "No interface",
  open: "Open, holding spawn checks until something closes it",
  queued: "Queued prayer box, which a strong event (e.g. a shot or a penance death) drops",
  guaranteed: "Queued second interface, which opens once the one before it closes",
};

/** Returns the dots for the scroller's first two interfaces, open or queued, in the order they open. */
export function interfaceDots({ open, queued }: ScrollerInterfaces): InterfaceDot[] {
  const waiting = queued.map(({ kind }): InterfaceDot => (kind === "second" ? "guaranteed" : "queued"));
  return [...(open === null ? [] : ["open" as const]), ...waiting].slice(0, 2);
}

/** Returns the wave time of the next spawn check, a dash once the wave has ended, or when a death failed it. */
export function nextCheckText(game: Game): string {
  if (game.failedOn !== null) {
    return `failed: death at ${waveSeconds(game.failedOn).toFixed(1)}s`;
  }
  return game.waveEndTick === null ? `${waveSeconds(game.schedule.nextSpawnCheck).toFixed(1)}s` : NO_CALL;
}

function runnerSummary(game: Game): string {
  const { killed, escaped, allDeadTick, counts } = game.runners;
  const escapes = escaped > 0 ? ` · ${escaped} escaped` : "";
  return counts.total === 0 ? NOT_SPAWNING : (deadAt(allDeadTick) ?? `${killed} / ${counts.total} killed${escapes}`);
}

/** Returns how many healers are dead, or when the last one died. */
export function healerSummary(game: Game): string {
  const { killed, allDeadTick, counts } = game.healers;
  return counts.total === 0 ? NOT_SPAWNING : (deadAt(allDeadTick) ?? `${killed} / ${counts.total} killed`);
}

function deadAt(tick: number | null): string | null {
  return tick === null ? null : `all dead at ${waveSeconds(tick).toFixed(1)}s`;
}
