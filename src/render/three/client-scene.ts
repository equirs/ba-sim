import {
  AlwaysDepth,
  BufferGeometry,
  Color,
  DoubleSide,
  FrontSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  SRGBColorSpace,
  Vector3,
} from "three";
import type { Tile } from "../../sim/tile";
import { hslToRgb } from "../osrs/jagex-color";
import type { FloorDump, ModelDump, ObjectDump, ObjectSizes, SceneDump, ShapeDump, UpperTileDump } from "./client-dump";
import type { Terrain } from "./terrain";
import { type Footprint, TileOrder } from "./tile-order";

const FINE = 128;
// the client's color for a corner it doesn't draw
const HIDDEN = 12345678;
const FLAT_FACE = -1;
const HIDDEN_FACE = -2;
const TURN = 2048;

// what a tile holds, in the order the client draws it: under a bridge, the dumped plane, then the plane above
const LAYERS = ["belowFloor", "belowObjects", "floor", "objects", "upperFloor", "upperObjects"] as const;
type Layer = (typeof LAYERS)[number];

export interface ClientScene {
  readonly floors: Group;
  readonly objects: Group;
  /** The objects' faces the client blends with what's behind them, which hide nothing. */
  readonly translucent: Group;
  /** The order the client draws the floors and objects in, which depends on the camera's tile. */
  readonly order: TileOrder;
}

/**
 * Builds a dumped client scene's floors and objects in the client's own lit colors, so it needs no lights. Flat floor
 * tiles take their heights from the terrain. Objects the view draws itself, such as traps that change with their
 * charges, are left out.
 */
export function buildClientScene(
  dump: SceneDump,
  terrain: Terrain,
  skipObjects: ReadonlySet<number>,
  sizes: ObjectSizes,
): ClientScene {
  const cells = new Cells(dump.camera.brightness);
  dump.tiles.forEach((tile) => {
    addFloor(cells.triangles(single(tile), "floor"), terrain.corners(tile), tile);
    if (tile.below !== undefined) {
      addFloor(cells.triangles(single(tile), "belowFloor"), cornersAt(tile, tile.heights), tile.below);
    }
  });
  dump.upperTiles?.forEach((tile) =>
    addFloor(cells.triangles(single(tile), "upperFloor"), cornersAt(tile, tile.heights), tile),
  );
  dump.objects
    .filter((object) => object.model !== undefined && !skipObjects.has(object.id))
    .forEach((object) => {
      const footprint = footprintOf(object, sizes);
      const layer = object.below === true ? "belowObjects" : object.plane !== undefined ? "upperObjects" : "objects";
      addObject(cells.triangles(footprint, layer), cells.triangles(footprint, layer, true), object);
    });
  return cells.build();
}

function single({ x, y }: Tile): Footprint {
  return { x, y, width: 1, height: 1 };
}

/** Returns the tiles under an object, centered on its position. Only scenery comes in sizes, turned with the object. */
export function footprintOf(object: ObjectDump, sizes: ObjectSizes): Footprint {
  const size = object.kind === "game" ? sizes.get(object.id) : undefined;
  if (size === undefined) {
    return single({ x: Math.floor(object.x / FINE), y: Math.floor(object.y / FINE) });
  }
  const [width, height] = object.rotation % 2 === 0 ? size : [size[1], size[0]];
  return { x: Math.round(object.x / FINE - width / 2), y: Math.round(object.y / FINE - height / 2), width, height };
}

/** Returns an object's model in the client's lit colors, around its own position, e.g. to draw it apart from the scene. */
export function objectGeometry(dump: SceneDump, id: number): BufferGeometry | undefined {
  const object = dump.objects.find((candidate) => candidate.id === id && candidate.model !== undefined);
  return object === undefined ? undefined : placedObjectGeometry(dump, object);
}

/** Returns the geometry of one of the dump's objects, around its own position. */
export function placedObjectGeometry(dump: SceneDump, object: ObjectDump): BufferGeometry {
  const triangles = new Triangles(dump.camera.brightness);
  addObject(triangles, triangles, { ...object, x: 0, y: 0, z: 0 });
  return triangles.geometry();
}

/** Returns where an object stands in the world. */
export function objectPosition({ x, y, z }: ObjectDump): Vector3 {
  return world(x, y, z);
}

/** Collects triangles by footprint and layer, then builds a mesh per layer that has any. */
class Cells {
  private readonly cells = new Map<
    string,
    { readonly footprint: Footprint; readonly layers: Map<string, Triangles> }
  >();

  constructor(private readonly brightness: number) {}

  triangles(footprint: Footprint, layer: Layer, translucent = false): Triangles {
    const { x, y, width, height } = footprint;
    const key = `${x},${y},${width},${height}`;
    const cell = this.cells.get(key) ?? { footprint: { x, y, width, height }, layers: new Map<string, Triangles>() };
    this.cells.set(key, cell);
    const name = translucent ? `${layer} translucent` : layer;
    const triangles = cell.layers.get(name) ?? new Triangles(this.brightness);
    cell.layers.set(name, triangles);
    return triangles;
  }

  build(): ClientScene {
    const scene = { floors: new Group(), objects: new Group(), translucent: new Group(), order: new TileOrder() };
    this.cells.forEach(({ footprint, layers }) =>
      LAYERS.forEach((layer, index) =>
        [false, true].forEach((translucent) => {
          const triangles = layers.get(translucent ? `${layer} translucent` : layer);
          if (triangles === undefined || triangles.empty) {
            return;
          }
          const isFloor = layer.endsWith("Floor") || layer === "floor";
          const mesh = new Mesh(
            triangles.geometry(),
            isFloor ? FLOOR_MATERIAL : translucent ? TRANSLUCENT_MATERIAL : OBJECT_MATERIAL,
          );
          (isFloor ? scene.floors : translucent ? scene.translucent : scene.objects).add(mesh);
          scene.order.add(footprint, index * 2 + Number(translucent), mesh);
        }),
      ),
    );
    return scene;
  }
}

// floors paint over what was drawn before them, as in the client, but still write their depth for later tiles' objects
const FLOOR_MATERIAL = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide, depthFunc: AlwaysDepth });
// the client draws model faces only from the front, e.g. not the black backs of the arena's cliffs
const OBJECT_MATERIAL = new MeshBasicMaterial({ vertexColors: true, side: FrontSide });
const TRANSLUCENT_MATERIAL = new MeshBasicMaterial({
  vertexColors: true,
  side: FrontSide,
  transparent: true,
  depthWrite: false,
});

// a fine point of the region, with the game's north along -z and lower heights higher up
function world(x: number, y: number, height: number): Vector3 {
  return new Vector3(x / FINE, -height / FINE, -y / FINE);
}

// a tile's south-west, south-east, north-east and north-west corners at the given heights
function cornersAt(
  { x, y }: { readonly x: number; readonly y: number },
  [sw, se, ne, nw]: UpperTileDump["heights"],
): [Vector3, Vector3, Vector3, Vector3] {
  const corner = (dx: number, dy: number, height: number) => world((x + dx) * FINE, (y + dy) * FINE, height);
  return [corner(0, 0, sw), corner(1, 0, se), corner(1, 1, ne), corner(0, 1, nw)];
}

function addFloor(
  triangles: Triangles,
  [sw, se, ne, nw]: readonly [Vector3, Vector3, Vector3, Vector3],
  { paint, shape }: FloorDump,
): void {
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
      color = new Color().setRGB(
        ((rgb >> 16) & 255) / 255,
        ((rgb >> 8) & 255) / 255,
        (rgb & 255) / 255,
        SRGBColorSpace,
      );
      this.rgb.set(packed, color);
    }
    return color;
  }
}
