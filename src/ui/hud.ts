import type { Timeline } from "../timeline";
import type { Game } from "../sim/game";
import { actionLabel, stallLabel } from "./action-label";
import { waveSeconds } from "../sim/wave/schedule";
import type { Player } from "../sim/player/player";
import type { Tile } from "../sim/tile";
import type { PenanceGroup } from "../sim/penance/penance-group";
import type { PenanceCounts } from "../sim/waves";
import { required } from "./dom";
import { drawQueue, queueMarks } from "./queue-row";

const NONE = "–";
const NOT_SPAWNING = "off";
const PLACES = ["1st", "2nd", "3rd", "4th", "5th"];

/** Shows the player's tile and action, and the state of the wave. */
export class Hud {
  private readonly stall: HTMLElement;
  private readonly queue: HTMLElement;
  private readonly nextCheck: HTMLElement;
  private readonly pid: HTMLElement;
  private readonly westSide: HTMLElement;
  private readonly eastSide: HTMLElement;
  private readonly position: HTMLElement;
  private readonly hovered: HTMLElement;
  private readonly action: HTMLElement;

  constructor(
    root: HTMLElement,
    private readonly timeline: Timeline,
  ) {
    this.stall = required(root, "[data-hud=stall]");
    this.queue = required(root, "[data-hud=queue]");
    this.nextCheck = required(root, "[data-hud=next-check]");
    this.pid = required(root, "[data-hud=pid]");
    this.westSide = required(root, "[data-hud=west-side]");
    this.eastSide = required(root, "[data-hud=east-side]");
    this.position = required(root, "[data-hud=position]");
    this.hovered = required(root, "[data-hud=hovered]");
    this.action = required(root, "[data-hud=action]");
  }

  update(hoveredTile: Tile | null): void {
    const { game, player } = this.timeline;
    this.stall.textContent = stallText(game);
    drawQueue(this.queue, queueMarks(game));
    this.nextCheck.textContent = nextCheckText(game);
    this.nextCheck.classList.toggle("held-check", isCheckHeld(game));
    this.pid.textContent = pidText(game, player);
    this.drawScrollerSide(scrollerSide(game, player));
    drawCounts(this.westSide, westSideCounts(game));
    drawCounts(this.eastSide, eastSideCounts(game));
    this.position.textContent = `(${player.position.x}, ${player.position.y})`;
    this.hovered.textContent = hoveredTile === null ? "–" : `(${hoveredTile.x}, ${hoveredTile.y})`;
    this.action.textContent = actionLabel(game, player);
  }

  private drawScrollerSide(side: ScrollerSide | null): void {
    if (side === null) {
      delete this.pid.dataset.side;
      this.pid.removeAttribute("title");
    } else if (this.pid.dataset.side !== side) {
      this.pid.dataset.side = side;
      this.pid.title = side === "before" ? "Before scroller" : "After scroller";
    }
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

/** Returns the wave time of the next spawn check, a dash once the wave has ended, or when a death failed it. */
export function nextCheckText(game: Game): string {
  if (game.failedOn !== null) {
    return `failed: death at ${waveSeconds(game.failedOn).toFixed(1)}s`;
  }
  if (game.waveEndTick !== null) {
    return NONE;
  }
  const { nextSpawnCheck } = game.schedule;
  // a check that an interface held past its time runs on the tick after the interface closes
  const runsOn = isCheckHeld(game) ? nextSpawnCheck : Math.max(nextSpawnCheck, game.ticks + 1);
  return `${waveSeconds(runsOn).toFixed(1)}s`;
}

/** Returns whether the scroller's interfaces will hold the next spawn check, unless something else closes them. */
export function isCheckHeld({ failedOn, waveEndTick, schedule, ticks }: Game): boolean {
  return failedOn === null && waveEndTick === null && schedule.holdsNextCheck(ticks);
}

/** Returns the player's place in the latest tick's turn order, e.g. "2nd". */
export function pidText({ turnOrder }: Game, player: Player): string {
  return PLACES[turnOrder.findIndex((seat) => seat.player === player)] ?? NONE;
}

type ScrollerSide = "before" | "after";

/** Returns which side of the scroller's turn the player's came on, or null for the scroller or without one. */
export function scrollerSide({ turnOrder }: Game, player: Player): ScrollerSide | null {
  const place = turnOrder.findIndex((seat) => seat.player === player);
  const scroller = turnOrder.findIndex((seat) => seat.scroller);
  if (place === -1 || scroller === -1 || place === scroller) {
    return null;
  }
  return place < scroller ? "before" : "after";
}

/** Returns the fighter and ranger kills, or when the last of each died (e.g. "54.0 F" and "3/7 R"). */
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
  return allDeadTick === null ? `${killed}/${counts.total}` : waveSeconds(allDeadTick).toFixed(1);
}
