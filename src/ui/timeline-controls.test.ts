import { describe, expect, it } from "vitest";
import { tickLabel, tutorialStrip } from "./timeline-controls";

describe("tickLabel", () => {
  it("shows the tick number", () => {
    expect(tickLabel(125, "ticks")).toBe("125");
  });

  it("shows wave time without minutes", () => {
    expect(tickLabel(125, "seconds")).toBe("75.0");
  });
});

describe("tutorialStrip", () => {
  it("marks each tutorial's ticks up to the latest tick", () => {
    expect(
      tutorialStrip(
        [
          { from: 10, to: 20 },
          { from: 90, to: 120 },
          { from: 130, to: 140 },
        ],
        100,
      ),
    ).toBe(
      "linear-gradient(to right, transparent 10%, var(--tutorial) 10% 20%, transparent 20%, " +
        "transparent 90%, var(--tutorial) 90% 100%, transparent 100%)",
    );
  });

  it("leaves a gap between back-to-back tutorials", () => {
    const strip = tutorialStrip(
      [
        { from: 10, to: 20 },
        { from: 20, to: 30 },
      ],
      100,
    );
    expect(strip).toContain("var(--tutorial) 10% calc(20% - 3px)");
    expect(strip).toContain("var(--tutorial) 20% 30%");
  });

  it("marks nothing without tutorials", () => {
    expect(tutorialStrip([], 100)).toBe("none");
  });
});
