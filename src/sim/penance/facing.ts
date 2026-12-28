import { angleToward } from "../../ba-sim/core/tile";
import { sameTile, type Tile } from "../tile";

/** The way NPCs face as they spawn, which is south, in degrees clockwise from north. */
export const SPAWN_FACING = 180;

interface Turning {
  readonly position: Tile;
  readonly previousPosition: Tile;
  facing: number;
}

/**
 * Turns the NPC toward its target, or else the way it stepped. One that stands still without a target, or on its
 * target's tile, keeps its facing.
 */
export function turn(npc: Turning, target: Tile | null): void {
  const { position, previousPosition } = npc;
  if (target !== null) {
    npc.facing = sameTile(position, target) ? npc.facing : angleToward(position, target);
  } else if (!sameTile(position, previousPosition)) {
    npc.facing = angleToward(previousPosition, position);
  }
}
