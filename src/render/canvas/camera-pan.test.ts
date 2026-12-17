import { describe, expect, it } from "vitest";
import { Camera } from "../camera";
import { CameraPan } from "./camera-pan";

const ORIGIN = { x: 0, y: 0 };
const canvas = { addEventListener: () => undefined } as unknown as HTMLCanvasElement;

function panned(): { camera: Camera; pan: CameraPan } {
  const camera = new Camera(20);
  camera.held = { x: 10, y: 0 };
  return { camera, pan: new CameraPan(canvas, camera) };
}

describe("camera pan", () => {
  it("holds the pan for the first 3 seconds of play", () => {
    const { camera, pan } = panned();
    pan.recenter(2.9, ORIGIN);
    expect(camera.held).toEqual({ x: 10, y: 0 });
  });

  it("then eases back, the gap shrinking by e every 0.7 seconds", () => {
    const { camera, pan } = panned();
    pan.recenter(2, ORIGIN);
    pan.recenter(2, ORIGIN);
    expect(camera.held?.x).toBeCloseTo(10 * Math.exp(-1 / 0.7));
  });

  it("moves with the followed point while the gap to it shrinks", () => {
    const { camera, pan } = panned();
    pan.recenter(3, ORIGIN);
    pan.recenter(1, { x: 4, y: 2 });
    expect(camera.held?.x).toBeCloseTo(4 + 10 * Math.exp(-1 / 0.7));
    expect(camera.held?.y).toBeCloseTo(2);
  });

  it("follows again once the gap is tiny", () => {
    const { camera, pan } = panned();
    pan.recenter(3, ORIGIN);
    pan.recenter(10, ORIGIN);
    expect(camera.held).toBeNull();
  });

  it("catches up with a running player and follows exactly", () => {
    const { camera, pan } = panned();
    const frame = 1 / 60;
    // running is 2 tiles a tick of 0.6 seconds
    for (let t = 0; t < 10; t += frame) {
      pan.recenter(frame, { x: (t * 2) / 0.6, y: 0 });
    }
    expect(camera.held).toBeNull();
  });
});
