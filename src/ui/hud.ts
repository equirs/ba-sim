import type { Timeline } from "../timeline";
import type { Game } from "../sim/game";
import type { ScrollerInterfaces } from "../sim/wave/scroller-interfaces";
import { actionLabel, stallLabel } from "./action-label";
import { waveSeconds } from "../sim/wave/schedule";
import type { Tile } from "../sim/tile";
import type { PenanceGroup } from "../sim/penance/penance-group";
import type { PenanceCounts } from "../sim/waves";
import { required } from "./dom";

const NONE = "–";
const NOT_SPAWNING = "off";
const FEWEST_DOTS = 2;

/** Shows the seat's tile and the rows for the seat (e.g. the trap for a defender). */
export class Hud {
  private readonly stall: HTMLElement;
  private readonly interfaces: HTMLElement;
  private readonly nextCheck: HTMLElement;
  private readonly trap: HTMLElement;
  private readonly westSide: HTMLElement;
  private readonly eastSide: HTMLElement;
  private readonly seatRows: readonly HTMLElement[];
  private readonly position: HTMLElement;
  private readonly hovered: HTMLElement;
  private readonly action: HTMLElement;

  constructor(
    root: HTMLElement,
    private readonly timeline: Timeline,
  ) {
    this.stall = required(root, "[data-hud=stall]");
    this.interfaces = required(root, "[data-hud=interfaces]");
    this.nextCheck = required(root, "[data-hud=next-check]");
    this.trap = required(root, "[data-hud=trap]");
    this.westSide = required(root, "[data-hud=west-side]");
    this.eastSide = required(root, "[data-hud=east-side]");
    this.seatRows = [...root.querySelectorAll<HTMLElement>("[data-hud-seats]")];
    this.position = required(root, "[data-hud=position]");
    this.hovered = required(root, "[data-hud=hovered]");
    this.action = required(root, "[data-hud=action]");
  }

  update(hoveredTile: Tile | null): void {
    const { game, player } = this.timeline;
    this.stall.textContent = stallText(game);
    this.drawInterfaces(interfaceDots(game.schedule.interfaces));
    this.nextCheck.textContent = nextCheckText(game);
    const repairing = player.activity?.kind === "repair";
    this.trap.textContent = repairing ? "repairing" : `${game.traps.east.charges} / 2`;
    drawCounts(this.westSide, westSideCounts(game));
    drawCounts(this.eastSide, eastSideCounts(game));
    const { seat } = this.timeline;
    this.seatRows.forEach((row) => (row.hidden = !row.dataset.hudSeats!.split(", ").includes(seat)));
    this.position.textContent = `(${player.position.x}, ${player.position.y})`;
    this.hovered.textContent = hoveredTile === null ? "–" : `(${hoveredTile.x}, ${hoveredTile.y})`;
    this.action.textContent = actionLabel(game, player);
  }

  private drawInterfaces(dots: readonly InterfaceDot[]): void {
    const { children } = this.interfaces;
    while (children.length > dots.length) {
      this.interfaces.lastElementChild!.remove();
    }
    while (children.length < dots.length) {
      const dot = document.createElement("span");
      dot.className = "interfaces__dot";
      this.interfaces.append(dot);
    }
    dots.forEach((state, i) => {
      const dot = children[i] as HTMLElement;
      dot.dataset.state = state;
      dot.title = DOT_TITLES[state];
    });
  }
}

/** Returns the scroller's current stall and the wave time it ends. */
export function stallText(game: Game): string {
  const end = stallEndText(game);
  return game.scrollerStall === null || end === null ? NONE : `${stallLabel(game.scrollerStall)}, ends ${end}`;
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
  queued: "Queued prayer box. All of them open as one once the stall ends",
  guaranteed: "Queued second interface, which opens once the one before it closes",
};

/** Returns a dot for each of the scroller's interfaces in the order they open, with empty ones up to two. */
export function interfaceDots({ open, queued }: ScrollerInterfaces): InterfaceDot[] {
  const waiting = queued.map(({ kind }): InterfaceDot => (kind === "second" ? "guaranteed" : "queued"));
  const dots: InterfaceDot[] = [...(open === null ? [] : ["open" as const]), ...waiting];
  const missing = Math.max(0, FEWEST_DOTS - dots.length);
  return [...dots, ...Array.from({ length: missing }, () => "empty" as const)];
}

/** Returns the wave time of the next spawn check, a dash once the wave has ended, or when a death failed it. */
export function nextCheckText(game: Game): string {
  if (game.failedOn !== null) {
    return `failed: death at ${waveSeconds(game.failedOn).toFixed(1)}s`;
  }
  return game.waveEndTick === null ? `${waveSeconds(game.schedule.nextSpawnCheck).toFixed(1)}s` : NONE;
}

/** Returns the fighter and ranger kills, or when the last of each died (e.g. "54.0 F" and "3 / 7 R"). */
export function westSideCounts({ combat }: Game): string[] {
  return [`${killText(combat.fighter)} F`, `${killText(combat.ranger)} R`];
}

/** Returns the runner and healer kills like {@link westSideCounts}. */
export function eastSideCounts({ runners, healers }: Game): string[] {
  return [`${killText(runners)} R`, `${killText(healers)} H`];
}

function drawCounts(row: HTMLElement, counts: readonly string[]): void {
  row.replaceChildren(
    ...counts.map((count) => {
      const span = document.createElement("span");
      span.textContent = count;
      return span;
    }),
  );
}

function killText({ killed, allDeadTick, counts }: PenanceGroup<unknown, PenanceCounts>): string {
  if (counts.total === 0) {
    return NOT_SPAWNING;
  }
  return allDeadTick === null ? `${killed} / ${counts.total}` : waveSeconds(allDeadTick).toFixed(1);
}
