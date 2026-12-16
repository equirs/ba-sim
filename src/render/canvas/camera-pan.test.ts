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

  it("then eases back, the gap shrinking by e each second", () => {
    const { camera, pan } = panned();
    pan.recenter(2, ORIGIN);
    pan.recenter(2, ORIGIN);
    expect(camera.held?.x).toBeCloseTo(10 / Math.E);
  });

  it("eases toward where the followed point is now", () => {
    const { camera, pan } = panned();
    pan.recenter(3, ORIGIN);
    pan.recenter(1, { x: 4, y: 2 });
    expect(camera.held?.x).toBeCloseTo(4 + 6 / Math.E);
    expect(camera.held?.y).toBeCloseTo(2 - 2 / Math.E);
  });

  it("follows again once the gap is tiny", () => {
    const { camera, pan } = panned();
    pan.recenter(3, ORIGIN);
    pan.recenter(10, ORIGIN);
    expect(camera.held).toBeNull();
  });
});
