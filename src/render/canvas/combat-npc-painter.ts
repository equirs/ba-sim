import type { StackedActor } from "../actor-stacks";
import type { CombatNpc } from "../../sim/penance/combat-npcs/combat-npc";
import type { Game } from "../../sim/game";
import { PALETTE } from "../palette";
import type { ActorOpacity } from "./render-fade";

// half a square's side, in tiles, as for healers
const HALF_SIDE = 0.34;

interface CombatPaintCamera {
  readonly tileSize: number;
  toScreen(place: { readonly x: number; readonly y: number }): { readonly x: number; readonly y: number };
}

function paintOne(ctx: CanvasRenderingContext2D, camera: CombatPaintCamera, npc: CombatNpc, progress: number): void {
  const place = {
    x: npc.previousPosition.x + (npc.position.x - npc.previousPosition.x) * progress + 0.5,
    y: npc.previousPosition.y + (npc.position.y - npc.previousPosition.y) * progress + 0.5,
  };
  const { x, y } = camera.toScreen(place);
  ctx.fillStyle = npc.dying ? PALETTE.combatDying : npc.kind === "fighter" ? PALETTE.fighter : PALETTE.ranger;
  const half = camera.tileSize * HALF_SIDE;
  ctx.fillRect(x - half, y - half, half * 2, half * 2);
}

/** Paints the fighters and rangers the viewer's client draws as colored squares, like the other penance. */
export function paintCombatNpcs(
  ctx: CanvasRenderingContext2D,
  camera: CombatPaintCamera,
  game: Game,
  {
    progress,
    opacity,
    drawn,
  }: { readonly progress: number; readonly opacity: ActorOpacity; readonly drawn: ReadonlySet<StackedActor> },
): void {
  for (const group of Object.values(game.combat)) {
    for (const npc of group.list.filter((each) => drawn.has(each))) {
      ctx.globalAlpha = opacity(npc.position);
      paintOne(ctx, camera, npc, progress);
    }
  }
  ctx.globalAlpha = 1;
}
