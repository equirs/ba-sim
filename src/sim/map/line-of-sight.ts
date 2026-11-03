import { chebyshev, type Tile } from "../tile";
import type { CollisionMap } from "./collision-map";
import { SIGHT_EAST, SIGHT_FULL, SIGHT_NORTH, SIGHT_SOUTH, SIGHT_WEST } from "./flags";

/**
 * Returns whether `to` is visible from `from` with the OSRS player line of sight, which runners also use. It walks
 * the longer axis one tile at a time in 16.16 fixed point, checking the edge crossed on each axis.
 */
export function hasLineOfSight(map: CollisionMap, from: Tile, to: Tile): boolean {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dx) > Math.abs(dy)) {
    return isClear({
      major: dx,
      minor: dy,
      minorStart: from.y,
      flagsAt: (majorOffset, minorTile) => map.flagsAt(from.x + majorOffset, minorTile),
      majorBlock: dx > 0 ? SIGHT_WEST : SIGHT_EAST,
      minorBlock: dy < 0 ? SIGHT_NORTH : SIGHT_SOUTH,
    });
  }
  return isClear({
    major: dy,
    minor: dx,
    minorStart: from.x,
    flagsAt: (majorOffset, minorTile) => map.flagsAt(minorTile, from.y + majorOffset),
    majorBlock: dy > 0 ? SIGHT_SOUTH : SIGHT_NORTH,
    minorBlock: dx < 0 ? SIGHT_EAST : SIGHT_WEST,
  });
}

const NPC_SIGHT_RANGE = 15;

/**
 * Returns whether an NPC on `from` can see a player on `to`, which also has to be within 15 tiles. The sight line runs
 * from the player to the NPC, as in BaSim's healer check, and walls make the two directions differ.
 */
export function npcCanSee(map: CollisionMap, from: Tile, to: Tile): boolean {
  return chebyshev(from, to) <= NPC_SIGHT_RANGE && hasLineOfSight(map, to, from);
}

/** A sight line split into the axis it steps along (major) and the axis it drifts along (minor). */
interface Ray {
  readonly major: number;
  readonly minor: number;
  readonly minorStart: number;
  readonly flagsAt: (majorOffset: number, minorTile: number) => number;
  // the edge flag on a tile entered along each axis
  readonly majorBlock: number;
  readonly minorBlock: number;
}

function isClear({ major, minor, minorStart, flagsAt, majorBlock, minorBlock }: Ray): boolean {
  const length = Math.abs(major);
  if (length === 0) {
    return true;
  }
  const step = Math.sign(major);
  const slope = Math.trunc((minor * 65536) / length);
  let position = minorStart * 65536 + 0x8000 - (minor < 0 ? 1 : 0);
  for (let offset = step; Math.abs(offset) <= length; offset += step) {
    const minorTile = position >> 16;
    if ((flagsAt(offset, minorTile) & (majorBlock | SIGHT_FULL)) !== 0) {
      return false;
    }
    position += slope;
    const nextMinorTile = position >> 16;
    if (nextMinorTile !== minorTile && (flagsAt(offset, nextMinorTile) & (minorBlock | SIGHT_FULL)) !== 0) {
      return false;
    }
  }
  return true;
}

/** Returns the walkable tiles that an NPC on `from` can see, including its own. */
export function tilesInNpcSight(map: CollisionMap, from: Tile): Tile[] {
  const visible: Tile[] = [];
  for (let y = from.y - NPC_SIGHT_RANGE; y <= from.y + NPC_SIGHT_RANGE; y++) {
    for (let x = from.x - NPC_SIGHT_RANGE; x <= from.x + NPC_SIGHT_RANGE; x++) {
      const to = { x, y };
      if (map.isWalkable(to) && npcCanSee(map, from, to)) {
        visible.push(to);
      }
    }
  }
  return visible;
}
