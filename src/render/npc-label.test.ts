import { describe, expect, it } from "vitest";
import { Healer } from "../sim/penance/healers/healer";
import { tile } from "../sim/tile";
import { npcLabel } from "./npc-label";

const spawnedOn = (tick: number) => new Healer(3, tile(0, 0), 30, tick);

describe("npc labels", () => {
  it("shows nothing, the index or the spawn time", () => {
    expect(npcLabel(spawnedOn(90), "none")).toBeNull();
    expect(npcLabel(spawnedOn(90), "index")).toBe("3");
    expect(npcLabel(spawnedOn(90), "spawn")).toBe("54s");
  });

  it("keeps a decimal for spawn times off whole seconds", () => {
    expect(npcLabel(spawnedOn(11), "spawn")).toBe("6.6s");
    expect(npcLabel(spawnedOn(3), "spawn")).toBe("1.8s");
  });
});
