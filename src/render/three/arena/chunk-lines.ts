import { BufferGeometry, LineBasicMaterial, LineSegments, type Vector3 } from "three";
import type { CollisionMap } from "../../../sim/map/collision-map";
import type { Point } from "../../camera";
import type { Terrain } from "./terrain";

// runners search food by these 8x8 chunks
const CHUNK = 8;
// enough above the floor to win its depth test, which runs along the same tile edges
const LIFT = 0.02;

/**
 * Builds thin lines on the floor along the 8x8 chunk edges, across the map's walkable area, following its slopes.
 * Objects in front of them hide them.
 */
export function buildChunkLines(map: CollisionMap, terrain: Terrain): LineSegments {
  const bounds = walkableBounds(map);
  const points: Vector3[] = [];
  // a segment per tile edge, each between two corners on the ground
  const edge = (from: Point, to: Point) => points.push(terrain.at(from, LIFT), terrain.at(to, LIFT));
  for (let x = Math.ceil(bounds.minX / CHUNK) * CHUNK; x <= bounds.maxX + 1; x += CHUNK) {
    for (let y = bounds.minY; y <= bounds.maxY; y++) {
      edge({ x, y }, { x, y: y + 1 });
    }
  }
  for (let y = Math.ceil(bounds.minY / CHUNK) * CHUNK; y <= bounds.maxY + 1; y += CHUNK) {
    for (let x = bounds.minX; x <= bounds.maxX; x++) {
      edge({ x, y }, { x: x + 1, y });
    }
  }
  const material = new LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.45 });
  return new LineSegments(new BufferGeometry().setFromPoints(points), material);
}

function walkableBounds(map: CollisionMap): { minX: number; maxX: number; minY: number; maxY: number } {
  const bounds = { minX: map.size, maxX: 0, minY: map.size, maxY: 0 };
  for (let x = 0; x < map.size; x++) {
    for (let y = 0; y < map.size; y++) {
      if (map.isWalkable({ x, y })) {
        bounds.minX = Math.min(bounds.minX, x);
        bounds.maxX = Math.max(bounds.maxX, x);
        bounds.minY = Math.min(bounds.minY, y);
        bounds.maxY = Math.max(bounds.maxY, y);
      }
    }
  }
  return bounds;
}
