import { describe, expect, it } from "vitest";
import { tile } from "../sim/tile";
import { Camera } from "./camera";

describe("Camera", () => {
  const camera = new Camera(20);
  camera.width = 400;
  camera.height = 300;
  camera.center = { x: 10.5, y: 10.5 };

  it("maps the viewport center to the centered tile", () => {
    expect(camera.toTile({ x: 200, y: 150 })).toEqual(tile(10, 10));
  });

  it("puts north up and east right", () => {
    expect(camera.toTile({ x: 200, y: 150 - 20 })).toEqual(tile(10, 11));
    expect(camera.toTile({ x: 200 + 20, y: 150 })).toEqual(tile(11, 10));
  });

  it("maps a tile center back to its tile", () => {
    expect(camera.toTile(camera.toScreen({ x: 3.5, y: 17.5 }))).toEqual(tile(3, 17));
  });

  it("holds a panned view in place as the followed point moves, the dragged map moving with the pointer", () => {
    const panned = new Camera(20);
    panned.width = 400;
    panned.height = 300;
    panned.follow({ x: 10.5, y: 10.5 });
    const under = panned.toTile({ x: 200, y: 150 });
    panned.pan(40, -20);
    expect(panned.toTile({ x: 240, y: 130 })).toEqual(under);
    panned.follow({ x: 12.5, y: 10.5 });
    expect(panned.center).toEqual({ x: 8.5, y: 9.5 });
  });
});
