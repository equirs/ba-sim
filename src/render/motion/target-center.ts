import { actorOf, targetTile } from "../../sim/commands/interactions";
import type { Point } from "../camera";
import { actorOpacity, type RenderRangeOptions } from "../canvas/render-fade";
import type { Frame, OutlineTarget } from "../view";
import { actorAlong } from "./interpolate";

/**
 * Returns the world point of a target's center, partway through the tick for one that moves. Returns null for an actor
 * that has left, or that lies beyond the player's render distance while those are hidden.
 */
export function targetCenter(
  target: OutlineTarget,
  { game, player, progress }: Pick<Frame, "game" | "player" | "progress">,
  range: RenderRangeOptions,
): Point | null {
  if (target.kind === "tile") {
    return centerOf(target.tile);
  }
  const actor = actorOf(game, target);
  if (actor === null) {
    return centerOf(targetTile(game, target));
  }
  if (actor === undefined || actorOpacity(player, range)(actor.position) === 0) {
    return null;
  }
  return actorAlong(actor, progress);
}

function centerOf({ x, y }: Point): Point {
  return { x: x + 0.5, y: y + 0.5 };
}
