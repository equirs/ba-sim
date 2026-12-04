import {
  BoxGeometry,
  CanvasTexture,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  PlaneGeometry,
  Quaternion,
  SRGBColorSpace,
  Vector3,
} from "three";
import type { CollisionMap } from "../../../sim/map/collision-map";
import { FLOOR, OBJECT, UNLOADED, WALL_EAST, WALL_NORTH, WALL_SOUTH, WALL_WEST } from "../../../sim/map/flags";
import { Camera } from "../../camera";
import { paintMap } from "../../map-painter";
import { PALETTE } from "../../palette";
import { toWorld } from "../coordinates";

const PIXELS_PER_TILE = 16;
const WALL_HEIGHT = 1.1;
const WALL_THICKNESS = 0.12;
const OBSTACLE_HEIGHT = 0.7;

// wall flag, then the middle of the tile edge it sits on and whether that edge runs east to west
const WALL_EDGES: readonly (readonly [number, number, number, boolean])[] = [
  [WALL_NORTH, 0.5, 1, true],
  [WALL_EAST, 1, 0.5, false],
  [WALL_SOUTH, 0.5, 0, true],
  [WALL_WEST, 0, 0.5, false],
];

/** Builds the floor, walls and blocked tiles of a map. The floor's texture is the 2D view's painting of the map. */
export function buildArena(map: CollisionMap): { ground: Mesh; objects: Group } {
  const objects = new Group();
  objects.add(boxes(walls(map), PALETTE.wall), boxes(obstacles(map), PALETTE.object));
  return { ground: floor(map), objects };
}

function floor(map: CollisionMap): Mesh {
  const canvas = document.createElement("canvas");
  canvas.width = map.size * PIXELS_PER_TILE;
  canvas.height = canvas.width;
  const camera = new Camera(PIXELS_PER_TILE);
  camera.width = canvas.width;
  camera.height = canvas.height;
  camera.center = { x: map.size / 2, y: map.size / 2 };
  // the scene's own chunk lines show the zones
  paintMap(canvas.getContext("2d")!, camera, map, false);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  const geometry = new PlaneGeometry(map.size, map.size);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(map.size / 2, 0, -map.size / 2);
  return new Mesh(geometry, new MeshLambertMaterial({ map: texture }));
}

// each box as a center and size in world units
interface Box {
  readonly center: Vector3;
  readonly size: Vector3;
}

function walls(map: CollisionMap): Box[] {
  const found: Box[] = [];
  forEachLoadedTile(map, (x, y, flags) => {
    for (const [flag, dx, dy, eastWest] of WALL_EDGES) {
      if ((flags & flag) !== 0) {
        const size = eastWest
          ? new Vector3(1, WALL_HEIGHT, WALL_THICKNESS)
          : new Vector3(WALL_THICKNESS, WALL_HEIGHT, 1);
        found.push({ center: toWorld({ x: x + dx, y: y + dy }, WALL_HEIGHT / 2), size });
      }
    }
  });
  return found;
}

function obstacles(map: CollisionMap): Box[] {
  const found: Box[] = [];
  forEachLoadedTile(map, (x, y, flags) => {
    if ((flags & OBJECT) !== 0 && (flags & FLOOR) === 0) {
      const size = new Vector3(0.9, OBSTACLE_HEIGHT, 0.9);
      found.push({ center: toWorld({ x: x + 0.5, y: y + 0.5 }, OBSTACLE_HEIGHT / 2), size });
    }
  });
  return found;
}

function forEachLoadedTile(map: CollisionMap, visit: (x: number, y: number, flags: number) => void): void {
  for (let x = 0; x < map.size; x++) {
    for (let y = 0; y < map.size; y++) {
      const flags = map.flagsAt(x, y);
      if (flags !== UNLOADED) {
        visit(x, y, flags);
      }
    }
  }
}

function boxes(found: readonly Box[], color: string): InstancedMesh {
  const mesh = new InstancedMesh(new BoxGeometry(1, 1, 1), new MeshLambertMaterial({ color }), found.length);
  const rotation = new Quaternion();
  found.forEach(({ center, size }, i) => mesh.setMatrixAt(i, new Matrix4().compose(center, rotation, size)));
  return mesh;
}
