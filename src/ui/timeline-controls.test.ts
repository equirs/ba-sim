import { describe, expect, it } from "vitest";
import { tickLabel } from "./timeline-controls";

describe("tickLabel", () => {
  it("shows the tick number", () => {
    expect(tickLabel(125, "ticks")).toBe("125");
  });

  it("shows wave time without minutes", () => {
    expect(tickLabel(125, "seconds")).toBe("75.0");
  });
});
