import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  type MeshBasicMaterialParameters,
  SRGBColorSpace,
  Vector3,
} from "three";
import { hslToRgb } from "../osrs/jagex-color";
import type { ModelDump, ObjectDump, SceneDump, ShapeDump, TileDump } from "./client-dump";
import type { Terrain } from "./terrain";

const FINE = 128;
// the client's color for a corner it doesn't draw
const HIDDEN = 12345678;
const FLAT_FACE = -1;
const HIDDEN_FACE = -2;
const TURN = 2048;

export interface ClientScene {
  /** The floor tiles, drawn before everything else as the client does. */
  readonly ground: Mesh;
  /** A mesh per object, each clipped below its tile's ground. */
  readonly objects: Group;
  /** The ids of the objects the scene draws, so stand-ins for them can be left out. */
  readonly objectIds: ReadonlySet<number>;
}

/**
 * Builds a dumped client scene's floor and objects in the client's own lit colors, so it needs no lights. Flat floor tiles
 * take their heights from the terrain. Objects the view draws itself, such as traps that change with their charges,
 * are left out.
 */
export function buildClientScene(dump: SceneDump, terrain: Terrain, skipObjects: ReadonlySet<number>): ClientScene {
  const ground = new Triangles(dump.camera.brightness);
  dump.tiles.forEach((tile) => addTile(ground, terrain, tile));
  const drawn = dump.objects.filter((object) => object.model !== undefined && !skipObjects.has(object.id));
  const objects = new Group();
  drawn.forEach((object) => {
    const triangles = new Triangles(dump.camera.brightness);
    addObject(triangles, object);
    const tile = { x: Math.floor(object.x / FINE), y: Math.floor(object.y / FINE) };
    objects.add(new Mesh(triangles.geometry(), material({ clippingPlanes: [terrain.undergroundClip(tile)] })));
  });
  return {
    ground: new Mesh(ground.geometry(), material()),
    objects,
    objectIds: new Set(drawn.map((object) => object.id)),
  };
}

function material(parameters: MeshBasicMaterialParameters = {}): MeshBasicMaterial {
  return new MeshBasicMaterial({ vertexColors: true, side: DoubleSide, ...parameters });
}

// a fine point of the region, with the game's north along -z and lower heights higher up
function world(x: number, y: number, height: number): Vector3 {
  return new Vector3(x / FINE, -height / FINE, -y / FINE);
}

function addTile(triangles: Triangles, terrain: Terrain, { x, y, paint, shape }: TileDump): void {
  if (shape !== undefined) {
    addShape(triangles, shape);
  }
  if (paint === undefined || paint.colors[2] === HIDDEN) {
    return;
  }
  const [sw, se, ne, nw] = terrain.corners({ x, y });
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

function addObject(triangles: Triangles, { x, y, z, orientation, model }: ObjectDump): void {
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
    if (colors !== null) {
      triangles.add([vertex(a), vertex(model.faces[1][face]!), vertex(model.faces[2][face]!)], colors);
    }
  });
}

// a face's three corner colors, or null when the client doesn't draw it
function faceColors(model: ModelDump, face: number): [number, number, number] | null {
  const [first, second, third] = model.colors.map((corner) => corner[face]!) as [number, number, number];
  const transparency = (model.transparencies?.[face] ?? 0) & 0xff;
  if (third === HIDDEN_FACE || transparency >= 254) {
    return null;
  }
  return third === FLAT_FACE ? [first, first, first] : [first, second, third];
}

/** Collects triangles with a lit HSL color per corner, converted the way the client does at its brightness. */
class Triangles {
  private readonly positions: number[] = [];
  private readonly colors: number[] = [];
  private readonly rgb = new Map<number, Color>();

  constructor(private readonly brightness: number) {}

  add(corners: readonly [Vector3, Vector3, Vector3], hsl: readonly [number, number, number]): void {
    corners.forEach((corner, i) => {
      this.positions.push(corner.x, corner.y, corner.z);
      const color = this.color(hsl[i]!);
      this.colors.push(color.r, color.g, color.b);
    });
  }

  geometry(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute("color", new Float32BufferAttribute(this.colors, 3));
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
