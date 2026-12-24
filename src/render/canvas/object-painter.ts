import {
  ATTACKER_DISPENSER_OBJECT,
  COLLECTOR_CONVERTER,
  DEFENDER_DISPENSER_OBJECT,
  HEALER_DISPENSER_OBJECT,
} from "../../sim/arena-layout";
import type { TrapName } from "../../sim/commands/commands";
import type { Game } from "../../sim/game";
import type { Trap } from "../../sim/wave/trap";
import type { Tile } from "../../sim/tile";
import type { Camera } from "../camera";
import type { ArenaContext } from "../map-painter";
import { PALETTE } from "../palette";

// the item machines and the converter, in their roles' colors
const MACHINES: readonly { readonly tile: Tile; readonly color: string }[] = [
  { tile: ATTACKER_DISPENSER_OBJECT, color: PALETTE.attackerDispenser },
  { tile: DEFENDER_DISPENSER_OBJECT, color: PALETTE.dispenser },
  { tile: HEALER_DISPENSER_OBJECT, color: PALETTE.healerDispenser },
  { tile: COLLECTOR_CONVERTER, color: PALETTE.converter },
];

/** The parts of the game whose objects draw. */
export interface ArenaObjects {
  readonly layout: Pick<Game["layout"], "eggLaunchers" | "eggHoppers">;
  readonly traps: Readonly<Record<TrapName, Pick<Trap, "tile" | "charges">>>;
}

/** Draws the item machines, the converter, each egg launcher and hopper, and each trap. */
export function paintObjects(ctx: ArenaContext, camera: Camera, { layout, traps }: ArenaObjects): void {
  MACHINES.forEach(({ tile, color }) => paintObject(ctx, camera, tile, color));
  layout.eggLaunchers.forEach((launcher) => paintObject(ctx, camera, launcher, PALETTE.launcherOutline));
  layout.eggHoppers.forEach((hopper) => paintObject(ctx, camera, hopper, PALETTE.hopperOutline));
  for (const trap of Object.values(traps)) {
    paintObject(ctx, camera, trap.tile, trap.charges === 0 ? PALETTE.trapBroken : PALETTE.trap);
  }
}

/** Returns the square an object draws in on its tile. */
export function objectBox(camera: Camera, t: Tile): { x: number; y: number; size: number } {
  const corner = camera.tileCorner(t);
  const inset = camera.tileSize * 0.15;
  return { x: corner.x + inset, y: corner.y + inset, size: camera.tileSize - 2 * inset };
}

function paintObject(ctx: ArenaContext, camera: Camera, t: Tile, color: string): void {
  const { x, y, size } = objectBox(camera, t);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, size, size);
}
