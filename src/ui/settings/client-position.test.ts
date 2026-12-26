import { describe, expect, it } from "vitest";
import { readPage } from "../../../html-includes.js";
import { parseClientPosition, positionMargins } from "./client-position";

describe("parseClientPosition", () => {
  it("reads the vertical side, then the horizontal one", () => {
    expect(parseClientPosition("top right")).toEqual({ x: 1, y: 0 });
    expect(parseClientPosition("center center")).toEqual({ x: 0.5, y: 0.5 });
    expect(parseClientPosition("bottom left")).toEqual({ x: 0, y: 1 });
  });

  it("falls back to the top left", () => {
    expect(parseClientPosition("")).toEqual({ x: 0, y: 0 });
    expect(parseClientPosition("middle")).toEqual({ x: 0, y: 0 });
  });
});

describe("positionMargins", () => {
  it("leaves the free space on the far sides", () => {
    expect(positionMargins({ x: 0, y: 0 })).toBe("0 auto auto 0");
    expect(positionMargins({ x: 0.5, y: 0.5 })).toBe("auto auto auto auto");
    expect(positionMargins({ x: 1, y: 1 })).toBe("auto 0 0 auto");
  });
});

describe("the position buttons", () => {
  it("cover each position once", () => {
    const positions = [...readPage("index.html").matchAll(/data-position="([^"]+)"/g)].map(([, name]) => name!);
    const places = positions.map((name) => JSON.stringify(parseClientPosition(name)));
    expect(new Set(places).size).toBe(9);
    expect(positions).toHaveLength(9);
  });
});
