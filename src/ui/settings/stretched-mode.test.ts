import { describe, expect, it } from "vitest";
import type { ClientSize } from "./client-size";
import { stretchedSizes } from "./stretched-mode";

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
