import {
  BufferGeometry,
  Color,
  DoubleSide,
  FrontSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  type MeshBasicMaterialParameters,
  SRGBColorSpace,
  Vector3,
} from "three";
import { hslToRgb } from "../osrs/jagex-color";
import type { FloorDump, ModelDump, ObjectDump, SceneDump, ShapeDump, TileDump, UpperTileDump } from "./client-dump";
import type { Terrain } from "./terrain";

const FINE = 128;
// the client's color for a corner it doesn't draw
const HIDDEN = 12345678;
const FLAT_FACE = -1;
const HIDDEN_FACE = -2;
const TURN = 2048;
// a see-through glow on the penance spawns, in dumps but not seen in game
const UNSEEN_OBJECT_IDS: ReadonlySet<number> = new Set([20240]);

export interface ClientScene {
  /** The floor tiles, drawn before everything else as the client does. */
  readonly ground: Mesh;
  /** A mesh per object, each clipped below its tile's ground. */
  readonly objects: Group;
}

/**
 * Builds a dumped client scene's floor and objects in the client's own lit colors, so it needs no lights. Flat floor tiles
 * take their heights from the terrain. Objects the view draws itself, such as traps that change with their charges,
 * are left out. Objects are clipped below their tile's ground unless the tile has no floor, e.g. the healer spring's pit.
 */
export function buildClientScene(dump: SceneDump, terrain: Terrain, skipObjects: ReadonlySet<number>): ClientScene {
  const ground = new Triangles(dump.camera.brightness);
  dump.tiles.forEach((tile) => addTile(ground, terrain, tile));
  dump.upperTiles?.forEach((tile) => addFloor(ground, cornersAt(tile, tile.heights), tile));
  const floored = new Set(dump.tiles.filter(hasFloor).map(({ x, y }) => `${x},${y}`));
  const drawn = dump.objects.filter(
    (object) => object.model !== undefined && !skipObjects.has(object.id) && !UNSEEN_OBJECT_IDS.has(object.id),
  );
  const objects = new Group();
  drawn.forEach((object) => {
    const [opaque, translucent] = [new Triangles(dump.camera.brightness), new Triangles(dump.camera.brightness)];
    addObject(opaque, translucent, object);
    const tile = { x: Math.floor(object.x / FINE), y: Math.floor(object.y / FINE) };
    const clippingPlanes = floored.has(`${tile.x},${tile.y}`) ? [terrain.undergroundClip(tile)] : [];
    objects.add(new Mesh(opaque.geometry(), material({ clippingPlanes, side: FrontSide })));
    if (!translucent.empty) {
      objects.add(new Mesh(translucent.geometry(), material({ clippingPlanes, side: FrontSide, transparent: true, depthWrite: false })));
    }
  });
  return {
    ground: new Mesh(ground.geometry(), material()),
    objects,
  };
}

function material(parameters: MeshBasicMaterialParameters = {}): MeshBasicMaterial {
  return new MeshBasicMaterial({ vertexColors: true, side: DoubleSide, ...parameters });
}

// a fine point of the region, with the game's north along -z and lower heights higher up
function world(x: number, y: number, height: number): Vector3 {
  return new Vector3(x / FINE, -height / FINE, -y / FINE);
}

function hasFloor({ paint, shape }: FloorDump): boolean {
  return shape !== undefined || (paint !== undefined && paint.colors[2] !== HIDDEN);
}

function addTile(triangles: Triangles, terrain: Terrain, tile: TileDump): void {
  addFloor(triangles, terrain.corners(tile), tile);
  if (tile.below !== undefined) {
    addFloor(triangles, cornersAt(tile, tile.heights), tile.below);
  }
}

// a tile's south-west, south-east, north-east and north-west corners at the given heights
function cornersAt(
  { x, y }: { readonly x: number; readonly y: number },
  [sw, se, ne, nw]: UpperTileDump["heights"],
): [Vector3, Vector3, Vector3, Vector3] {
  const corner = (dx: number, dy: number, height: number) => world((x + dx) * FINE, (y + dy) * FINE, height);
  return [corner(0, 0, sw), corner(1, 0, se), corner(1, 1, ne), corner(0, 1, nw)];
}

function addFloor(triangles: Triangles, [sw, se, ne, nw]: readonly [Vector3, Vector3, Vector3, Vector3], { paint, shape }: FloorDump): void {
  if (shape !== undefined) {
    addShape(triangles, shape);
  }
  if (paint === undefined || paint.colors[2] === HIDDEN) {
    return;
  }
  const [swColor, seColor, neColor, nwColor] = paint.colors;
  // the client splits a tile into these two triangles
  triangles.add([ne, nw, se], [neColor, nwColor, seColor]);
  triangles.add([sw, se, nw], [swColor, seColor, nwColor]);
}

function addShape(triangles: Triangles, shape: ShapeDump): void {
  const vertex = (i: number) => world(shape.vertexX[i]!, shape.vertexZ[i]!, shape.vertexY[i]!);
  shape.faces[0].forEach((a, face) => {
    const colors = shape.colors.map((corner) => corner[face]!) as [number, number, number];
    if (colors[0] !== HIDDEN) {
      triangles.add([vertex(a), vertex(shape.faces[1][face]!), vertex(shape.faces[2][face]!)], colors);
    }
  });
}

// faces the client blends with what's behind them go to the translucent triangles
function addObject(opaque: Triangles, translucent: Triangles, { x, y, z, orientation, model }: ObjectDump): void {
  if (model === undefined) {
    return;
  }
  const angle = (orientation / TURN) * Math.PI * 2;
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
  const vertex = (i: number) => {
    const [vx, vz] = [model.vertexX[i]!, model.vertexZ[i]!];
    return world(x + vz * sin + vx * cos, y + vz * cos - vx * sin, z + model.vertexY[i]!);
  };
  model.faces[0].forEach((a, face) => {
    const colors = faceColors(model, face);
    if (colors === null) {
      return;
    }
    const corners = [vertex(a), vertex(model.faces[1][face]!), vertex(model.faces[2][face]!)] as const;
    const transparency = transparencyOf(model, face);
    if (transparency === 0) {
      opaque.add(corners, colors);
    } else {
      translucent.add(corners, colors, 1 - transparency / 255);
    }
  });
}

// a face's three corner colors, or null when the client doesn't draw it
function faceColors(model: ModelDump, face: number): [number, number, number] | null {
  const [first, second, third] = model.colors.map((corner) => corner[face]!) as [number, number, number];
  if (third === HIDDEN_FACE || transparencyOf(model, face) >= 254) {
    return null;
  }
  return third === FLAT_FACE ? [first, first, first] : [first, second, third];
}

function transparencyOf(model: ModelDump, face: number): number {
  return (model.transparencies?.[face] ?? 0) & 0xff;
}

/** Collects triangles with a lit HSL color per corner, converted the way the client does at its brightness. */
class Triangles {
  private readonly positions: number[] = [];
  private readonly colors: number[] = [];
  private readonly rgb = new Map<number, Color>();

  constructor(private readonly brightness: number) {}

  get empty(): boolean {
    return this.positions.length === 0;
  }

  add(corners: readonly [Vector3, Vector3, Vector3], hsl: readonly [number, number, number], opacity = 1): void {
    corners.forEach((corner, i) => {
      this.positions.push(corner.x, corner.y, corner.z);
      const color = this.color(hsl[i]!);
      this.colors.push(color.r, color.g, color.b, opacity);
    });
  }

  geometry(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute("color", new Float32BufferAttribute(this.colors, 4));
    return geometry;
  }

  private color(hsl: number): Color {
    const packed = hsl & 0xffff;
    let color = this.rgb.get(packed);
    if (color === undefined) {
      const rgb = hslToRgb(packed, this.brightness);
      color = new Color().setRGB(((rgb >> 16) & 255) / 255, ((rgb >> 8) & 255) / 255, (rgb & 255) / 255, SRGBColorSpace);
      this.rgb.set(packed, color);
    }
    return color;
  }
}
