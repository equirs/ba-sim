import { describe, expect, it } from "vitest";
import { Healer } from "../sim/penance/healers/healer";
import { tile } from "../sim/tile";
import { healerLabel } from "./healer-info";

const spawnedOn = (tick: number) => new Healer(3, tile(0, 0), 30, tick);

describe("healer labels", () => {
  it("shows nothing, the index or the spawn time", () => {
    expect(healerLabel(spawnedOn(90), "none")).toBeNull();
    expect(healerLabel(spawnedOn(90), "index")).toBe("3");
    expect(healerLabel(spawnedOn(90), "spawn")).toBe("54s");
  });

  it("keeps a decimal for spawn times off whole seconds", () => {
    expect(healerLabel(spawnedOn(11), "spawn")).toBe("6.6s");
    expect(healerLabel(spawnedOn(3), "spawn")).toBe("1.8s");
  });
});
