import type { SceneObject } from "../commands/commands";
import { sameTile, tile, type Tile } from "../tile";

/** Scenery with menu ops, most of which only show a placeholder message. */
export interface Scenery extends SceneObject {
  /** The ops in the client's menu order, from the game cache. */
  readonly ops: readonly string[];
  /** The only tile it can be operated from. Without one, any side works. */
  readonly operatedFrom?: Tile;
}

export const HEALER_SPRING = "Healer spring";

type SceneryKind = Pick<Scenery, "id" | "name" | "ops" | "width" | "height">;

// object ids, names and ops from the game cache; tiles and sizes from the client's scene dumps of both arenas
const SPRING: SceneryKind = { id: 20150, name: HEALER_SPRING, ops: ["Drink-from", "Take-from"], width: 1, height: 1 };
const CAVE: SceneryKind = { id: 20237, name: "Penance cave", ops: ["Block"], width: 3, height: 2 };
const LAVA: SceneryKind = { id: 20232, name: "Lava crater", ops: ["Dunk"], width: 1, height: 1 };
const BIG_LAVA: SceneryKind = { ...LAVA, id: 20234, width: 2, height: 2 };
const POISON: SceneryKind = { id: 20233, name: "Poison crater", ops: ["Dunk"], width: 1, height: 1 };
const BIG_POISON: SceneryKind = { ...POISON, id: 20235, width: 2, height: 2 };
const MUSHROOM: SceneryKind = { id: 20250, name: "Petrified mushroom", ops: ["Get-Spikes"], width: 1, height: 1 };

// the kind on each south-west corner tile, written "x,y"
function placed(kind: SceneryKind, corners: string): Scenery[] {
  return corners.split(" ").map((corner) => {
    const [x, y] = corner.split(",").map(Number) as [number, number];
    return { kind: "object", ...kind, tile: tile(x, y) };
  });
}

/** The start room's ladder. */
export const LADDER: Scenery = {
  kind: "object",
  id: 20194,
  name: "Ladder",
  ops: ["Climb-up"],
  width: 1,
  height: 1,
  tile: tile(21, 16),
  operatedFrom: tile(21, 17),
};

export const HORN: Scenery = {
  kind: "object",
  id: 20247,
  name: "Horn of glory",
  ops: ["Call"],
  width: 2,
  height: 1,
  tile: tile(49, 20),
  operatedFrom: tile(51, 20),
};

/** The scenery with ops in every wave's arena. */
export const SHARED_SCENERY: readonly Scenery[] = [
  ...placed(SPRING, "26,14 26,15 27,14 27,15"),
  ...placed(CAVE, "17,47 23,48 35,48 41,47"),
  HORN,
  LADDER,
];

/** The scenery with ops that only wave 10's arena has. */
export const WAVE_TEN_SCENERY: readonly Scenery[] = [
  ...placed(LAVA, "12,35 15,25 16,19 16,43 45,43 49,27 50,34"),
  ...placed(BIG_LAVA, "11,27 14,39 38,17 45,40 50,30"),
  ...placed(POISON, "10,30 12,25 12,38 18,17 41,17 44,24 45,38 52,32"),
  ...placed(BIG_POISON, "10,32 14,22 46,25 48,36"),
  ...placed(MUSHROOM, "13,29 13,34 14,37 17,21 18,41 20,19 23,17 36,17 40,20 43,25 44,21 46,28 47,39 49,32"),
];

/** Returns the scenery whose south-west corner is on the tile. */
export function sceneryAt(scenery: readonly Scenery[], at: Tile): Scenery | undefined {
  return scenery.find((object) => sameTile(object.tile, at));
}

export function sceneryCovering(scenery: readonly Scenery[], { x, y }: Tile): Scenery | undefined {
  return scenery.find(
    ({ tile: corner, width, height }) =>
      x >= corner.x && y >= corner.y && x < corner.x + width && y < corner.y + height,
  );
}

/** Returns the scene object a click on the scenery lands on, in the shape the 3D view lists it. */
export function sceneObjectOf({ id, name, tile: at, width, height }: Scenery): SceneObject {
  return { kind: "object", id, name, tile: at, width, height };
}
