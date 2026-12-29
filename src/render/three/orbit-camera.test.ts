import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { facing, tileOf, toWorld } from "./coordinates";
import { DEFAULT_CAMERA_OPTIONS } from "../camera-options";
import { bindCameraDrag, OrbitCamera } from "./orbit-camera";

describe("world coordinates", () => {
  it("put the game's north along -z", () => {
    expect(toWorld({ x: 3, y: 5 })).toEqual(new Vector3(3, 0, -5));
  });

  it("find the tile under a ground point", () => {
    expect(tileOf(toWorld({ x: 36.5, y: 47.5 }))).toEqual({ x: 36, y: 47 });
    expect(tileOf(new Vector3(36.99, 0, -47.01))).toEqual({ x: 36, y: 47 });
  });
});

describe("model facing", () => {
  it("turns a south-facing model toward its step", () => {
    const front = (dx: number, dy: number) => new Vector3(0, 0, 1).applyAxisAngle(new Vector3(0, 1, 0), facing(dx, dy));
    expect(front(0, -1).z).toBeCloseTo(1);
    expect(front(0, 1).z).toBeCloseTo(-1);
    expect(front(1, 0).x).toBeCloseTo(1);
    expect(front(-1, 1).x).toBeLessThan(0);
  });
});

describe("orbit camera", () => {
  it("starts south of the target, looking north", () => {
    const camera = new OrbitCamera();
    const position = camera.positionFor(new Vector3(0, 0, 0));
    expect(position.x).toBeCloseTo(0);
    expect(position.y).toBeGreaterThan(0);
    expect(position.z).toBeGreaterThan(0);
  });

  it("keeps its distance from the target as it turns", () => {
    const camera = new OrbitCamera();
    camera.drag(250, -40);
    expect(camera.positionFor(new Vector3(10, 0, -10)).distanceTo(new Vector3(10, 0, -10))).toBeCloseTo(
      camera.distance,
    );
  });

  // a held key turns 92 (yaw) or 44 (pitch) of 16384 units each 20ms client cycle once up to speed
  it("turns at the client's top speeds for held arrow keys", () => {
    const camera = new OrbitCamera();
    camera.pitch = 0.4;
    camera.turnByKeys({ yaw: 1, pitch: 1 }, 0.5);
    const start = { yaw: camera.yaw, pitch: camera.pitch };
    camera.turnByKeys({ yaw: 1, pitch: 1 }, 0.02);
    expect(((camera.yaw - start.yaw) / (Math.PI * 2)) * 16384).toBeCloseTo(92, 0);
    expect(((camera.pitch - start.pitch) / (Math.PI * 2)) * 16384).toBeCloseTo(44, 0);
  });

  it("lags a cycle behind its top speed when a key is pressed, and coasts a cycle once it is released", () => {
    const camera = new OrbitCamera();
    camera.turnByKeys({ yaw: 1, pitch: 0 }, 1);
    const held = camera.yaw;
    camera.turnByKeys({ yaw: 0, pitch: 0 }, 1);
    const cycleAtTopSpeed = (92 / 16384) * Math.PI * 2;
    expect(held).toBeCloseTo(cycleAtTopSpeed * (50 - 1), 3);
    expect(camera.yaw - held).toBeCloseTo(cycleAtTopSpeed, 3);
  });

  it("turns the other way on each inverted axis", () => {
    const camera = new OrbitCamera({ ...DEFAULT_CAMERA_OPTIONS, invertYaw: true });
    const start = { yaw: camera.yaw, pitch: camera.pitch };
    camera.drag(100, -10);
    expect(camera.yaw).toBeLessThan(start.yaw);
    expect(camera.pitch).toBeLessThan(start.pitch);
  });

  it("orbits as far and sees as wide as the client did", () => {
    const camera = new OrbitCamera();
    // in game at pitch 2600 of 16384, the camera sat 1968 units from its focus, and a 580 pixel viewport with a scale of
    // 691 saw 45.5°, which is zoom 419
    camera.zoomLevel = 419;
    camera.drag(0, ((2600 / 16384) * Math.PI * 2 - camera.pitch) / ((13 / 16384) * Math.PI * 2));
    expect(camera.distance * 128).toBeCloseTo(1968, -1);
    expect(camera.fieldOfView()).toBeCloseTo(45.5, 1);
  });

  it("zooms by the zoom speed per notch, between the client's limits", () => {
    const options = { ...DEFAULT_CAMERA_OPTIONS };
    const camera = new OrbitCamera(options);
    camera.zoom(2);
    expect(camera.zoomLevel).toBe(562);
    camera.zoom(100);
    expect(camera.zoomLevel).toBe(896);
    options.expandInnerZoom = true;
    options.zoomSpeed = 100;
    camera.zoom(100);
    expect(camera.zoomLevel).toBe(1400);
    camera.zoom(-100);
    expect(camera.zoomLevel).toBe(128);
  });

  it("magnifies by a factor", () => {
    const camera = new OrbitCamera();
    camera.magnify(0.5);
    expect(camera.zoomLevel).toBe(256);
  });

  it("doubles the size of things every 256 zoom", () => {
    const camera = new OrbitCamera();
    const size = () => 1 / Math.tan((camera.fieldOfView() * Math.PI) / 360);
    const start = size();
    camera.zoomLevel += 256;
    expect(size() / start).toBeCloseTo(2);
  });

  it("raises its focus with the zoom", () => {
    const camera = new OrbitCamera();
    expect(camera.focusHeight * 128).toBe(83);
    camera.zoomLevel = 1024;
    expect(camera.focusHeight * 128).toBe(133);
  });

  it("turns faster at a higher camera speed", () => {
    const camera = new OrbitCamera({ ...DEFAULT_CAMERA_OPTIONS, cameraSpeed: 2 });
    const normal = new OrbitCamera();
    camera.drag(10, 0);
    normal.drag(10, 0);
    expect(camera.yaw).toBeCloseTo(normal.yaw * 2);
  });

  it("tilts from the horizon to past straight down with the expanded pitch limit, and back inside once it's off", () => {
    const options = { ...DEFAULT_CAMERA_OPTIONS, expandPitch: true };
    const camera = new OrbitCamera(options);
    camera.drag(0, 10_000);
    expect(camera.pitch).toBeCloseTo(1.59534);
    options.expandPitch = false;
    camera.turnByKeys({ yaw: 0, pitch: 0 }, 0.02);
    expect(camera.pitch).toBeCloseTo(1.1750293);
    options.expandPitch = true;
    camera.drag(0, -10_000);
    expect(camera.pitch).toBeLessThan(0.001);
  });

  it("eases its focus toward the player by a sixteenth of the gap each client cycle", () => {
    const camera = new OrbitCamera();
    camera.follow(new Vector3(0, 0, 0), 0);
    const focus = camera.follow(new Vector3(1, 0, 0), 0.02);
    expect(focus.x).toBeCloseTo(1 / 16);
  });

  it("follows the ground height at once", () => {
    const camera = new OrbitCamera();
    camera.follow(new Vector3(0, 0, 0), 0);
    expect(camera.follow(new Vector3(0, 2, 0), 0.02).y).toBe(2);
  });

  it("never tilts below the horizon or past straight down", () => {
    const camera = new OrbitCamera();
    camera.drag(0, -10_000);
    expect(camera.pitch).toBeGreaterThan(0);
    camera.drag(0, 10_000);
    expect(camera.pitch).toBeLessThan(Math.PI / 2);
  });
});

describe("camera drag", () => {
  const MIDDLE_HELD = 4;
  const LEFT_HELD = 1;

  function dragged() {
    // an unscaled canvas, 100 pixels square on the page and in layout
    const canvas = Object.assign(new EventTarget(), {
      setPointerCapture: () => undefined,
      getBoundingClientRect: () => ({ width: 100, height: 100 }),
      offsetWidth: 100,
      offsetHeight: 100,
    });
    const camera = new OrbitCamera();
    bindCameraDrag(canvas as unknown as HTMLCanvasElement, camera);
    const send = (type: string, clientX: number, buttons: number, button = -1) =>
      canvas.dispatchEvent(Object.assign(new Event(type), { button, buttons, clientX, clientY: 0, pointerId: 1 }));
    return { camera, send };
  }

  it("turns while a move reports the middle button held", () => {
    const { camera, send } = dragged();
    send("pointerdown", 0, MIDDLE_HELD, 1);
    send("pointermove", 10, MIDDLE_HELD);
    expect(camera.yaw).not.toBe(0);
  });

  it("stops once a move reports the middle button released, with no pointerup for it", () => {
    const { camera, send } = dragged();
    send("pointerdown", 0, MIDDLE_HELD, 1);
    send("pointermove", 10, MIDDLE_HELD);
    const { yaw } = camera;
    send("pointermove", 20, LEFT_HELD);
    send("pointerup", 20, 0, 0);
    send("pointermove", 30, 0);
    expect(camera.yaw).toBe(yaw);
  });
});
