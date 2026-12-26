import type { Camera, Mesh } from "three";
import type { Point } from "../../camera";
import type { ActorAnchor } from "../../view";
import { toCanvas, type ViewSize } from "../clickbox";
import { posedBox } from "../models/posed-box";

const FINE = 128;
// fine units the client places a health bar above a model
const BAR_ABOVE_MODEL = 15;
/**
 * How far above the ground the client draws players, in tiles. It is the vertical offset of their animations, which
 * the penance's don't have.
 */
export const PLAYER_LIFT = 8 / FINE;

/** Returns how tall a model stands in its current pose. */
export function modelHeight(body: Mesh): number {
  return posedBox(body).max.y - body.position.y;
}

/** Returns where the client draws a model's overhead graphics, or null when they are behind the camera. */
export function actorAnchor(body: Mesh, height: number, camera: Camera, size: ViewSize): ActorAnchor | null {
  const { y } = body.position;
  const head = toCanvas(body.position.clone().setY(y + height + BAR_ABOVE_MODEL / FINE), camera, size);
  const top = toCanvas(body.position.clone().setY(y + height), camera, size);
  const middle = toCanvas(body.position.clone().setY(y + height / 2), camera, size);
  return head === null || top === null || middle === null ? null : { head, top, middle };
}

/** Returns the point a number of fine units above the ground under a model, or null when it is behind the camera. */
export function pointAbove(body: Mesh, fineUnits: number, camera: Camera, size: ViewSize): Point | null {
  return toCanvas(body.position.clone().setY(body.position.y + fineUnits / FINE), camera, size);
}
