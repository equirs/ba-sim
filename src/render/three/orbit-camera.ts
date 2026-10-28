import { Vector3 } from "three";
import type { CameraTurn, DisplayOptions } from "../view";

// the client's camera, measured from frame logs, in fine units (128 to a tile) and angles of 16384 to a turn
const FINE = 128;
const TURN = 16384;
const MIN_PITCH = angle(1024);
const MAX_PITCH = angle(3064);
/** How high above the ground under the player the camera's focus is, in tiles. */
export const FOCUS_HEIGHT = 324 / FINE;
// the zoom is the client's scale, the focal length in pixels, over the range seen in game
const MIN_SCALE = 314;
const MAX_SCALE = 965;
const DEFAULT_SCALE = 512;
// radians of turn and tilt per pixel of middle-button drag
const DRAG_YAW_SPEED = angle(14.9);
const DRAG_PITCH_SPEED = angle(13);
// the focus closes this part of its gap to the player every 20ms client cycle
const FOLLOW_PER_CYCLE = 1 / 16;
const CYCLE_SECONDS = 0.02;
// radians per second while an arrow key is held
const KEY_YAW_SPEED = 2;
const KEY_PITCH_SPEED = 1.2;

/**
 * The client's camera: it orbits a point that trails the player, further away the higher it tilts, and zooms by
 * narrowing its field of view.
 */
export class OrbitCamera {
  /** Radians clockwise from looking north. */
  yaw = 0;
  /** Radians above the horizon. */
  pitch = MAX_PITCH;
  scale = DEFAULT_SCALE;
  private focus: Vector3 | null = null;

  constructor(private readonly inversion: Pick<DisplayOptions, "invertYaw" | "invertPitch"> = { invertYaw: false, invertPitch: false }) {}

  /** Returns the distance from the camera to its focus, in tiles. */
  get distance(): number {
    return (749 + 0.4688 * (this.pitch / (Math.PI * 2)) * TURN) / FINE;
  }

  /** Turns and tilts the camera by a drag of the given pixels. */
  drag(dx: number, dy: number): void {
    this.turn(dx * DRAG_YAW_SPEED, dy * DRAG_PITCH_SPEED);
  }

  /**
   * Moves the focus toward the target over the given seconds, as the client eases it toward the player, and returns
   * it. A jump of more than a few tiles (e.g. after a restart) snaps it there.
   */
  follow(target: Vector3, seconds: number): Vector3 {
    if (this.focus === null || this.focus.distanceTo(target) > 8) {
      this.focus = target.clone();
    }
    const remaining = Math.pow(1 - FOLLOW_PER_CYCLE, seconds / CYCLE_SECONDS);
    return this.focus.lerp(target, 1 - remaining).clone();
  }

  /** Turns the camera for the held arrow keys over the given seconds. */
  turnByKeys({ yaw, pitch }: CameraTurn, seconds: number): void {
    this.turn(yaw * KEY_YAW_SPEED * seconds, pitch * KEY_PITCH_SPEED * seconds);
  }

  zoom(factor: number): void {
    this.scale = clamp(this.scale * factor, MIN_SCALE, MAX_SCALE);
  }

  /** Returns the vertical field of view in degrees for a viewport of the given height in pixels. */
  fieldOfView(height: number): number {
    return (2 * Math.atan(height / 2 / this.scale) * 180) / Math.PI;
  }

  /** Returns where the camera sits to look at the target. */
  positionFor(target: Vector3): Vector3 {
    const across = this.distance * Math.cos(this.pitch);
    const offset = new Vector3(-Math.sin(this.yaw) * across, this.distance * Math.sin(this.pitch), Math.cos(this.yaw) * across);
    return target.clone().add(offset);
  }

  private turn(yaw: number, pitch: number): void {
    this.yaw += this.inversion.invertYaw ? -yaw : yaw;
    this.pitch = clamp(this.pitch + (this.inversion.invertPitch ? -pitch : pitch), MIN_PITCH, MAX_PITCH);
  }
}

function angle(units: number): number {
  return (units / TURN) * Math.PI * 2;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
