import { BufferGeometry, LineBasicMaterial, LineSegments, type Vector3 } from "three";
import type { CollisionMap } from "../../sim/map/collision-map";
import { toWorld } from "./coordinates";

// runners search food by these 8x8 chunks
const CHUNK = 8;
// just above the floor and its tile overlays
const LINE_HEIGHT = 0.04;

/** Builds thin lines on the floor along the 8x8 chunk edges, across the map's walkable area. */
export function buildChunkLines(map: CollisionMap): LineSegments {
  const bounds = walkableBounds(map);
  const points: Vector3[] = [];
  for (let x = Math.ceil(bounds.minX / CHUNK) * CHUNK; x <= bounds.maxX + 1; x += CHUNK) {
    points.push(toWorld({ x, y: bounds.minY }, LINE_HEIGHT), toWorld({ x, y: bounds.maxY + 1 }, LINE_HEIGHT));
  }
  for (let y = Math.ceil(bounds.minY / CHUNK) * CHUNK; y <= bounds.maxY + 1; y += CHUNK) {
    points.push(toWorld({ x: bounds.minX, y }, LINE_HEIGHT), toWorld({ x: bounds.maxX + 1, y }, LINE_HEIGHT));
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
