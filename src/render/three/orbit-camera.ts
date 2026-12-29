import { cssScale } from "../css-scale";
import { Euler, Vector3 } from "three";
import { DEFAULT_CAMERA_OPTIONS, type CameraOptions } from "../camera-options";
import type { CameraTurn } from "../view";

const MIDDLE_BUTTON = 1;
// the middle button's bit in a pointer event's `buttons`
const MIDDLE_BUTTON_HELD = 4;

// the client's camera, in fine units (128 to a tile) and angles of 16384 to a turn
const FINE = 128;
const TURN = 16384;
// the client's pitch limits in radians, and the wider ones of RuneLite's pitch relaxer
const PITCH_LIMITS = { min: Math.PI / 8, max: 1.1750293 };
const EXPANDED_PITCH_LIMITS = { min: 3.834952e-4, max: 1.59534 };
// the zoom script's values (procs 42 and 626): the default and the limits, and RuneLite's expanded inner limit
const DEFAULT_ZOOM = 512;
const OUTER_ZOOM_LIMIT = 128;
const INNER_ZOOM_LIMIT = 896;
const EXPANDED_INNER_ZOOM_LIMIT = 1400;
// the zoom that doubles the size of things on screen
const ZOOM_PER_DOUBLING = 256;
// the client raises the focus by this on top of the zoom script's follow height (proc 42)
const FOCUS_LIFT = 8;
// a viewport this tall shows the zoom's focal length in pixels
const ZOOM_VIEWPORT_HEIGHT = 334;
// the client clamps RuneLite's camera speed to this range
const CAMERA_SPEEDS = { min: 0.2, max: 5 };
// radians of turn and tilt per pixel of middle-button drag
const DRAG_YAW_SPEED = angle(14.9);
const DRAG_PITCH_SPEED = angle(13);
// the focus closes this part of its gap to the player every 20ms client cycle
const FOLLOW_PER_CYCLE = 1 / 16;
const CYCLE_SECONDS = 0.02;
// top speeds in radians a second while an arrow key is held. A key's speed eases toward its top speed, or toward 0 once
// released, closing about half the gap each client cycle.
const KEY_YAW_SPEED = angle(92) / CYCLE_SECONDS;
const KEY_PITCH_SPEED = angle(44) / CYCLE_SECONDS;
const KEY_EASE_SECONDS = CYCLE_SECONDS;

/**
 * The client's camera: it orbits a point that trails the player, further away the higher it tilts, and zooms by
 * narrowing its field of view. Its focus rises with the zoom.
 */
export class OrbitCamera {
  /** Radians clockwise from looking north. */
  yaw = 0;
  /** Radians above the horizon. */
  pitch = PITCH_LIMITS.max;
  /** The zoom script's value. */
  zoomLevel = DEFAULT_ZOOM;
  private focus: Vector3 | null = null;
  // radians a second from the arrow keys
  private readonly keySpeed = { yaw: 0, pitch: 0 };

  constructor(private readonly options: CameraOptions = DEFAULT_CAMERA_OPTIONS) {}

  /** Returns how high the focus is above the ground under the player, in tiles. */
  get focusHeight(): number {
    return (FOCUS_LIFT + 25 + Math.floor((25 * this.zoomLevel) / 256)) / FINE;
  }

  /** Returns the distance from the camera to its focus, in tiles. */
  get distance(): number {
    return (749 + 0.4688 * (this.pitch / (Math.PI * 2)) * TURN) / FINE;
  }

  /** Turns and tilts the camera by a drag of the given pixels. */
  drag(dx: number, dy: number): void {
    const speed = this.speed;
    this.turn(dx * DRAG_YAW_SPEED * speed, dy * DRAG_PITCH_SPEED * speed);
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

  /**
   * Turns the camera for the held arrow keys over the given seconds, speeding up and coasting as the client does. It
   * also pulls the pitch back inside its limits, as the client does when the pitch relaxer turns off.
   */
  turnByKeys({ yaw, pitch }: CameraTurn, seconds: number): void {
    const speed = this.speed;
    this.turn(
      this.easeKey("yaw", yaw * KEY_YAW_SPEED * speed, seconds),
      this.easeKey("pitch", pitch * KEY_PITCH_SPEED * speed, seconds),
    );
  }

  /** Zooms by mouse wheel notches, in when positive, by the zoom speed each. */
  zoom(notches: number): void {
    this.zoomBy(notches * this.options.zoomSpeed);
  }

  /** Zooms so things on screen grow by the factor, or shrink by one below 1. */
  magnify(factor: number): void {
    this.zoomBy(ZOOM_PER_DOUBLING * Math.log2(factor));
  }

  /**
   * Returns the vertical field of view in degrees. A resizable client scales the zoom with its viewport's height, so the
   * field of view only depends on the zoom.
   */
  fieldOfView(): number {
    return (2 * Math.atan(ZOOM_VIEWPORT_HEIGHT / 2 / this.focalLength) * 180) / Math.PI;
  }

  // in pixels of a viewport ZOOM_VIEWPORT_HEIGHT tall
  private get focalLength(): number {
    return Math.floor(2 ** (7 + this.zoomLevel / ZOOM_PER_DOUBLING));
  }

  /** Returns the camera's turn, which looks at its focus from where {@link positionFor} puts it. */
  rotation(): Euler {
    return new Euler(-this.pitch, -this.yaw, 0, "YXZ");
  }

  /** Returns where the camera is to look at the target. */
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

  private get speed(): number {
    return clamp(this.options.cameraSpeed, CAMERA_SPEEDS.min, CAMERA_SPEEDS.max);
  }

  private zoomBy(change: number): void {
    const inner = this.options.expandInnerZoom ? EXPANDED_INNER_ZOOM_LIMIT : INNER_ZOOM_LIMIT;
    this.zoomLevel = clamp(this.zoomLevel + change, OUTER_ZOOM_LIMIT, inner);
  }

  private turn(yaw: number, pitch: number): void {
    const { min, max } = this.options.expandPitch ? EXPANDED_PITCH_LIMITS : PITCH_LIMITS;
    this.yaw += this.options.invertYaw ? -yaw : yaw;
    this.pitch = clamp(this.pitch + (this.options.invertPitch ? -pitch : pitch), min, max);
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
      const scale = cssScale(canvas);
      orbit.drag((event.clientX - last.x) / scale.x, (event.clientY - last.y) / scale.y);
      last = { x: event.clientX, y: event.clientY };
    }
  });
}
