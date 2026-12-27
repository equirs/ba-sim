import type { UseOn } from "../../sim/commands/commands";
import type { Game } from "../../sim/game";
import type { Tile } from "../../sim/tile";
import type { GameView, TeamMember } from "../views/game-view";
import type { TutorialSlide, TutorialTarget } from "../../ba-sim/core/tutorials";
import { isItem, isTile, isUseOn } from "../sandbox/command-check";

/** What a tutorial points at, with the NPCs and players the game knows. */
export type PointTarget = Extract<TutorialTarget, { readonly kind: "tile" | "item" }> | UseOn;

export interface ShownPoint {
  readonly at: PointTarget;
  /** Empty for an outline alone. */
  readonly label: string;
  /** CSS hex, e.g. "#ffff00". */
  readonly color: string;
}

/** A tutorial a script showed, as plain data that can cross to another thread. */
export interface ShownTutorial {
  /** The first tick it shows on. */
  readonly from: number;
  /** The first tick it no longer shows on. */
  readonly to: number;
  readonly slide: TutorialSlide;
  readonly dim: boolean;
  readonly points: readonly ShownPoint[];
  readonly los: Tile | null;
}

// the wave starts without a tutorial over it
const FIRST_TICK = 1;
const DEFAULT_COLOR = "#ffff00";
const MAX_LABEL = 40;

type Fields = Record<string, unknown>;

/** Returns whether the value is a slide, since a sandboxed script can pass anything. */
export function isSlide(value: unknown): value is TutorialSlide {
  const { title, body } = fieldsOf(value);
  return typeof title === "string" && title !== "" && typeof body === "string";
}

/**
 * Returns the tutorial a script's call shows from the tick on, or from tick 1 if the wave hasn't started. `resolve`
 * turns its targets into the game's own. Throws if an argument isn't what the call takes.
 */
export function shownTutorial(tick: number, slide: unknown, options: unknown, resolve: ResolveTarget): ShownTutorial {
  if (!isSlide(slide)) {
    throw new Error("a tutorial needs a title and a body");
  }
  const { ticks = 1, dim, points = [], los } = fieldsOf(options);
  if (!Number.isInteger(ticks) || (ticks as number) < 1) {
    throw new Error(`a tutorial shows for 1 tick or more, not ${JSON.stringify(ticks)}`);
  }
  if (!Array.isArray(points)) {
    throw new Error("a tutorial's points need to be a list");
  }
  const from = Math.max(tick, FIRST_TICK);
  return {
    from,
    to: from + (ticks as number),
    slide: { title: slide.title, body: slide.body, ...(slide.simOnly === true && { simOnly: true }) },
    dim: dim === true,
    points: points.map((point) => shownPoint(point, resolve)),
    los: los === undefined || los === null ? null : checkedTile(los),
  };
}

/** Finds what a script's target names in the game. */
export type ResolveTarget = (target: TutorialTarget) => PointTarget;

/** Returns the lookup for a script's targets, given its team and its view, which knows the NPCs' true ids. */
export function gameTargets(game: Game, team: readonly TeamMember[], view: GameView): ResolveTarget {
  return (target) => {
    if (target.kind === "tile" || target.kind === "item") {
      return target;
    }
    if (target.kind === "player") {
      const player = team.find(({ slot }) => slot === target.slot)?.player;
      return { kind: "player", index: game.participants.findIndex((each) => each.player === player) };
    }
    return view.trueTarget(target);
  };
}

/** Returns the tutorials cut short where a newer one replaces them, or where the script stopped if it did. */
export function shownSpans(log: readonly ShownTutorial[], stoppedOn: number | null): ShownTutorial[] {
  return log
    .map((shown, i) => ({ ...shown, to: Math.min(shown.to, log[i + 1]?.from ?? Infinity, stoppedOn ?? Infinity) }))
    .filter(({ from, to }) => from < to);
}

/** Returns the tutorial that shows once the tick has finished, if any. */
export function tutorialAt(spans: readonly ShownTutorial[], tick: number): ShownTutorial | null {
  return spans.find(({ from, to }) => from <= tick && tick < to) ?? null;
}

function shownPoint(value: unknown, resolve: ResolveTarget): ShownPoint {
  const { at, label, color } = fieldsOf(value);
  if (!isTarget(at)) {
    throw new Error(`a tutorial can't point at ${JSON.stringify(at)}`);
  }
  return {
    at: resolve(at),
    label: typeof label === "string" ? label.slice(0, MAX_LABEL) : "",
    color: typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color) ? color : DEFAULT_COLOR,
  };
}

function isTarget(value: unknown): value is TutorialTarget {
  const target = fieldsOf(value);
  switch (target.kind) {
    case "tile":
      return isTile(target.tile);
    case "item":
      return isItem(target.item);
    case "player":
      return [1, 2, 3, 4, 5].includes(target.slot as number);
    default:
      return isUseOn(target);
  }
}

function checkedTile(value: unknown): Tile {
  if (!isTile(value)) {
    throw new Error(`not a tile: ${JSON.stringify(value)}`);
  }
  return { x: value.x, y: value.y };
}

function fieldsOf(value: unknown): Fields {
  return (typeof value === "object" && value !== null ? value : {}) as Fields;
}
