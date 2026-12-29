import { describe, expect, it } from "vitest";
import type { ClientSize } from "./client-size";
import { shrunkSizes, stretchedSizes } from "./stretched-mode";

const options = { keepAspectRatio: false, integerScaling: false, scalingFactor: 50 };
const fit: ClientSize = { sizing: "exact", width: null, height: null };

describe("stretchedSizes", () => {
  it("draws the game smaller by the scaling factor and stretches it over the parent", () => {
    expect(stretchedSizes({ width: 1800, height: 1200 }, fit, options)).toEqual({
      real: { width: 1200, height: 800 },
      stretched: { width: 1800, height: 1200 },
    });
  });

  it("draws at a set client size, stretched over the parent", () => {
    const sizes = stretchedSizes({ width: 1800, height: 1200 }, { ...fit, width: 1000 }, options);
    expect(sizes).toEqual({ real: { width: 1000, height: 800 }, stretched: { width: 1800, height: 1200 } });
  });

  it("caps the drawn size at a max client size", () => {
    const client: ClientSize = { sizing: "max", width: 1000, height: 900 };
    const { real } = stretchedSizes({ width: 1800, height: 1200 }, client, options);
    expect(real).toEqual({ width: 1000, height: 800 });
  });

  it("never draws the game smaller than the fixed client", () => {
    const { real } = stretchedSizes({ width: 1000, height: 600 }, fit, options);
    expect(real.width).toBeGreaterThanOrEqual(765);
    expect(real.height).toBe(503);
  });

  it("stretches only by whole numbers with integer scaling", () => {
    const integer = { ...options, integerScaling: true };
    expect(stretchedSizes({ width: 1800, height: 1200 }, fit, integer).stretched).toEqual({ width: 1200, height: 800 });
    const doubled = stretchedSizes({ width: 2000, height: 1100 }, fit, { ...integer, scalingFactor: 100 });
    expect(doubled).toEqual({ real: { width: 1000, height: 550 }, stretched: { width: 2000, height: 1100 } });
  });

  it("keeps the drawn size's aspect ratio when asked", () => {
    const sizes = stretchedSizes(
      { width: 1600, height: 900 },
      { ...fit, width: 800, height: 600 },
      {
        ...options,
        keepAspectRatio: true,
      },
    );
    expect(sizes.stretched).toEqual({ width: 1200, height: 900 });
  });
});

describe("shrunkSizes", () => {
  it("fits the fixed client's height in a phone held sideways, filling the width", () => {
    const { real, stretched } = shrunkSizes({ width: 844, height: 294 })!;
    expect(real.height).toBe(503);
    expect(real.width / real.height).toBeCloseTo(844 / 294, 2);
    expect(stretched).toEqual({ width: 844, height: 294 });
  });

  it("fits the fixed client's width in a phone held upright, filling the height", () => {
    const { real } = shrunkSizes({ width: 412, height: 690 })!;
    expect(real.width).toBe(765);
    expect(real.height).toBeGreaterThan(503);
  });

  it("leaves an area with room for the client alone", () => {
    expect(shrunkSizes({ width: 765, height: 503 })).toBeNull();
  });
});
