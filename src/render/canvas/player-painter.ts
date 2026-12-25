import type { Game } from "../../sim/game";
import type { Player } from "../../sim/player/player";
import type { Seat } from "../../sim/player/scroll-order";
import type { StackedActor } from "../actor-stacks";
import type { Camera, Point } from "../camera";
import { SANS_FONT } from "../fonts";
import { positionAlong } from "../motion/interpolate";
import { PALETTE } from "../palette";
import { ROLE_COLORS } from "../tile-indicators";
import type { ActorOpacity } from "./render-fade";

const TEAMMATE_OPACITY = 0.55;
const RADIUS = 0.3;
const LABEL_SIZE = 0.42;
// a letter per seat, which tells apart the two players of a role
const SEAT_LABELS: Readonly<Record<Seat, string>> = {
  "main attacker": "m",
  "2nd attacker": "2",
  healer: "h",
  "2nd healer": "2",
  collector: "c",
  leech: "l",
  defender: "d",
};

/** What the players draw from. */
export interface PlayerPaintFrame {
  readonly game: Game;
  /** The viewer, drawn on top without a letter. */
  readonly player: Player;
  readonly progress: number;
  readonly opacity: ActorOpacity;
  /** The players the client draws, as only the first of a still stack draws. */
  readonly drawn: ReadonlySet<StackedActor>;
}

/** Draws the players as circles in their role's colors: teammates faded with their seat's letter, then the viewer. */
export function paintPlayers(
  ctx: CanvasRenderingContext2D,
  camera: Camera,
  { game, player, progress, opacity, drawn }: PlayerPaintFrame,
): void {
  const placeOf = (each: Player) => positionAlong(each.previousPosition, each.stepsThisTick, progress);
  for (const { player: teammate, role, seat } of game.participants) {
    if (teammate !== player && drawn.has(teammate)) {
      ctx.globalAlpha = opacity(teammate.position) * TEAMMATE_OPACITY;
      paintPlayer(ctx, camera, placeOf(teammate), ROLE_COLORS[role]);
      paintLabel(ctx, camera, placeOf(teammate), seat === undefined ? role.charAt(0) : SEAT_LABELS[seat]);
    }
  }
  ctx.globalAlpha = 1;
  const own = game.participants.find((participant) => participant.player === player);
  paintPlayer(ctx, camera, placeOf(player), own === undefined ? PALETTE.player : ROLE_COLORS[own.role]);
}

function paintPlayer(ctx: CanvasRenderingContext2D, camera: Camera, at: Point, color: string): void {
  const center = camera.toScreen(at);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(center.x, center.y, camera.tileSize * RADIUS, 0, Math.PI * 2);
  ctx.fill();
}

function paintLabel(ctx: CanvasRenderingContext2D, camera: Camera, at: Point, text: string): void {
  const center = camera.toScreen(at);
  ctx.fillStyle = PALETTE.label;
  ctx.font = `bold ${Math.round(camera.tileSize * LABEL_SIZE)}px ${SANS_FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, center.x, center.y + 1);
}
