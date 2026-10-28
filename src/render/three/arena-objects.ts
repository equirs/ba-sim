import { BoxGeometry, Group, Mesh, MeshLambertMaterial, type BufferGeometry } from "three";
import { DEFENDER_DISPENSER_OBJECT } from "../../sim/arena-layout";
import type { Game } from "../../sim/game";
import { PALETTE } from "../palette";
import { modelMesh, type CacheModels } from "./cache-models";
import { tileCenter } from "./coordinates";
import type { Label } from "./labels";

const DISPENSER_HEIGHT = 1.2;
/** The runner trap's objects for 0, 1 and 2 charges, which the view draws itself instead of a client dump's. */
export const TRAP_OBJECT_IDS: ReadonlySet<number> = new Set([20231, 20230, 20135]);
export const DISPENSER_OBJECT_ID = 20242;
const TRAP_HEIGHT = 0.25;

/** Draws the defender dispenser and the traps, whose models show their charges. Stand-ins turn red when broken. */
export class ArenaObjects {
  readonly group = new Group();
  private readonly traps = new Map<string, Mesh>();
  private readonly dispenser: Mesh;

  constructor(private readonly models: CacheModels) {
    this.dispenser = objectMesh(models.dispenser, DISPENSER_HEIGHT, PALETTE.dispenser, tileCenter(DEFENDER_DISPENSER_OBJECT));
    this.group.add(this.dispenser);
  }

  /** Shows or hides the dispenser, e.g. when a client dump already has it. */
  showDispenser(shown: boolean): void {
    this.dispenser.visible = shown;
  }

  /** Colors the traps and returns labels with their charges. */
  update(game: Game): Label[] {
    return Object.values(game.traps).map((trap) => {
      let mesh = this.traps.get(trap.name);
      if (mesh === undefined) {
        mesh = objectMesh(this.models.trap, TRAP_HEIGHT, PALETTE.trap, tileCenter(trap.tile));
        this.traps.set(trap.name, mesh);
        this.group.add(mesh);
      }
      const color = trap.charges === 0 ? PALETTE.trapBroken : PALETTE.trap;
      const model = this.trapModel(trap.charges);
      if (model === undefined) {
        (mesh.material as MeshLambertMaterial).color.set(color);
      } else {
        mesh.geometry = model;
      }
      return { text: String(trap.charges), at: tileCenter(trap.tile, TRAP_HEIGHT + 0.3), color };
    });
  }

  private trapModel(charges: number): BufferGeometry | undefined {
    const { brokenTrap, damagedTrap, trap } = this.models;
    return [brokenTrap, damagedTrap, trap][charges];
  }
}

// a cache model on the tile, or a block of the stand-in color
function objectMesh(model: BufferGeometry | undefined, height: number, color: string, at: ReturnType<typeof tileCenter>): Mesh {
  if (model === undefined) {
    return block(height, color, at);
  }
  const mesh = modelMesh(model);
  mesh.position.copy(at);
  return mesh;
}

function block(height: number, color: string, at: ReturnType<typeof tileCenter>): Mesh {
  const mesh = new Mesh(new BoxGeometry(0.8, height, 0.8), new MeshLambertMaterial({ color }));
  mesh.position.copy(at).setY(height / 2);
  return mesh;
}
