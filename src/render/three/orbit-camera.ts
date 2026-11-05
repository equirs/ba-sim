import { Vector3 } from "three";
import type { CameraTurn, DisplayOptions } from "../view";

const MIDDLE_BUTTON = 1;
// the middle button's bit in a pointer event's `buttons`
const MIDDLE_BUTTON_HELD = 4;

// the client's camera, measured from frame logs, in fine units (128 to a tile) and angles of 16384 to a turn
const FINE = 128;
const TURN = 16384;
const MIN_PITCH = angle(1024);
const MAX_PITCH = angle(3064);
/** How high above the ground under the player the camera's focus is, in tiles (median of frame logs). */
export const FOCUS_HEIGHT = 67 / FINE;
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
// top speeds in radians a second while an arrow key is held, from frame logs. A key's speed eases toward its top
// speed, or toward 0 once released, closing about half the gap each client cycle.
const KEY_YAW_SPEED = angle(92) / CYCLE_SECONDS;
const KEY_PITCH_SPEED = angle(44) / CYCLE_SECONDS;
const KEY_EASE_SECONDS = CYCLE_SECONDS;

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
  // radians a second from the arrow keys
  private readonly keySpeed = { yaw: 0, pitch: 0 };

  constructor(
    private readonly inversion: Pick<DisplayOptions, "invertYaw" | "invertPitch"> = {
      invertYaw: false,
      invertPitch: false,
    },
  ) {}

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
   * it. Only the ground position eases: the height follows the target at once. A jump of more than a few tiles (e.g.
   * after a restart) snaps it there.
   */
  follow(target: Vector3, seconds: number): Vector3 {
    if (this.focus === null || this.focus.distanceTo(target) > 8) {
      this.focus = target.clone();
    }
    const remaining = Math.pow(1 - FOLLOW_PER_CYCLE, seconds / CYCLE_SECONDS);
    this.focus.lerp(target, 1 - remaining).setY(target.y);
    return this.focus.clone();
  }

  /** Turns the camera for the held arrow keys over the given seconds, speeding up and coasting as the client does. */
  turnByKeys({ yaw, pitch }: CameraTurn, seconds: number): void {
    this.turn(
      this.easeKey("yaw", yaw * KEY_YAW_SPEED, seconds),
      this.easeKey("pitch", pitch * KEY_PITCH_SPEED, seconds),
    );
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
    const offset = new Vector3(
      -Math.sin(this.yaw) * across,
      this.distance * Math.sin(this.pitch),
      Math.cos(this.yaw) * across,
    );
    return target.clone().add(offset);
  }

  // eases an axis's key speed toward the target over the seconds, and returns how far it turned meanwhile
  private easeKey(axis: "yaw" | "pitch", target: number, seconds: number): number {
    const start = this.keySpeed[axis];
    const remaining = Math.exp(-seconds / KEY_EASE_SECONDS);
    this.keySpeed[axis] = target + (start - target) * remaining;
    return target * seconds + (start - target) * KEY_EASE_SECONDS * (1 - remaining);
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

/** Turns the camera while the middle mouse button is held, as in OSRS. */
export function bindCameraDrag(canvas: HTMLCanvasElement, orbit: OrbitCamera): void {
  let last: { x: number; y: number } | null = null;
  canvas.addEventListener("pointerdown", (event) => {
    if (event.button === MIDDLE_BUTTON) {
      // stops the browser's autoscroll
      event.preventDefault();
      last = { x: event.clientX, y: event.clientY };
      canvas.setPointerCapture(event.pointerId);
    }
  });
  canvas.addEventListener("pointermove", (event) => {
    // pointerup only reports the last button released, so it can miss the middle button when another is held
    if ((event.buttons & MIDDLE_BUTTON_HELD) === 0) {
      last = null;
    }
    if (last !== null) {
      orbit.drag(event.clientX - last.x, event.clientY - last.y);
      last = { x: event.clientX, y: event.clientY };
    }
  });
}
