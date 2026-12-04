import { FrontSide, Group, MeshBasicMaterial, type BufferGeometry, type Material, type Mesh } from "three";
import {
  ATTACKER_DISPENSER_OBJECT,
  DEFENDER_DISPENSER_OBJECT,
  HEALER_DISPENSER_OBJECT,
} from "../../../sim/arena-layout";
import type { Game } from "../../../sim/game";
import type { ItemMachine } from "../../../sim/commands/item-machines";
import type { Tile } from "../../../sim/tile";
import { PALETTE } from "../../palette";
import {
  animatedMesh,
  type AnimatedMesh,
  type CacheAnimations,
  type CacheModelName,
  type CacheModels,
} from "../models/cache-models";
import type { Clickable } from "../clickbox";
import type { SceneDump } from "../models/client-dump";
import { objectGeometry } from "../client-scene";
import { objectMesh, place } from "./object-placing";
import type { Terrain } from "./terrain";

const TICK_SECONDS = 0.6;
const STAND_IN_HEIGHT = 1.2;

// the item machines by object id, each with its model and stand-in color
const MACHINES: readonly {
  readonly kind: ItemMachine;
  readonly objectId: number;
  readonly tile: Tile;
  readonly model: CacheModelName;
  readonly color: string;
}[] = [
  { kind: "dispenser", objectId: 20242, tile: DEFENDER_DISPENSER_OBJECT, model: "dispenser", color: PALETTE.dispenser },
  {
    kind: "healer-dispenser",
    objectId: 20243,
    tile: HEALER_DISPENSER_OBJECT,
    model: "healerDispenser",
    color: PALETTE.healerDispenser,
  },
  {
    kind: "attacker-dispenser",
    objectId: 20241,
    tile: ATTACKER_DISPENSER_OBJECT,
    model: "attackerDispenser",
    color: PALETTE.attackerDispenser,
  },
];

/** The ids of the item machines, which the view draws itself. */
export const DISPENSER_IDS: readonly number[] = MACHINES.map(({ objectId }) => objectId);

interface Dispenser {
  readonly kind: ItemMachine;
  readonly objectId: number;
  readonly tile: Tile;
  /** The machine at rest, in the scene dump's lit colors when the dump has it. */
  readonly rest: Mesh;
  readonly cache: { readonly geometry: BufferGeometry; readonly material: Material };
  /** The cache model, which plays the arm turning down, and the animation's length. */
  readonly using: AnimatedMesh | null;
  readonly useSeconds: number;
}

/** Draws the item machines, each turning its arm down from the tick a player uses it. */
export class Dispensers {
  readonly group = new Group();
  private readonly dispensers: readonly Dispenser[];

  constructor(models: CacheModels, animations: CacheAnimations) {
    this.dispensers = MACHINES.map(({ kind, objectId, tile, model, color }) => {
      const rest = objectMesh(models[model], STAND_IN_HEIGHT, color);
      const geometry = models[model];
      const clips = animations[model];
      const useSeconds = clips?.clips.play?.seconds;
      const using =
        geometry === undefined || clips === undefined || useSeconds === undefined
          ? null
          : animatedMesh(geometry, clips);
      this.group.add(rest, ...(using === null ? [] : [using.mesh]));
      const cache = { geometry: rest.geometry, material: rest.material as Material };
      return { kind, objectId, tile, rest, cache, using, useSeconds: useSeconds ?? 0 };
    });
  }

  /** Draws each machine at rest in the client's own lit colors when the region's scene dump has it. */
  useSceneDump(dump: SceneDump | undefined): void {
    for (const { rest, objectId, cache } of this.dispensers) {
      const geometry = dump === undefined ? undefined : objectGeometry(dump, objectId);
      rest.geometry = geometry ?? cache.geometry;
      rest.material =
        geometry === undefined ? cache.material : new MeshBasicMaterial({ vertexColors: true, side: FrontSide });
    }
  }

  /** Returns each machine's shown mesh, which a click tests. */
  get clickables(): Clickable[] {
    return this.dispensers.map(({ kind, rest, using }) => ({
      mesh: using?.mesh.visible === true ? using.mesh : rest,
      target: { kind },
    }));
  }

  /** Places the machines, showing each one's animation while it plays. */
  update(game: Game, terrain: Terrain, progress: number): void {
    const now = (game.ticks + progress) * TICK_SECONDS;
    for (const { kind, tile, rest, using, useSeconds } of this.dispensers) {
      place(rest, terrain, tile);
      const usedOn = game.machineUsedOn[kind];
      const seconds = usedOn === undefined ? null : now - usedOn * TICK_SECONDS;
      const playing = using !== null && seconds !== null && seconds < useSeconds;
      rest.visible = !playing;
      if (using !== null) {
        using.mesh.visible = playing;
        place(using.mesh, terrain, tile);
        if (playing) {
          using.animator?.show({ clip: "play", seconds, loop: false });
        }
      }
    }
  }
}
