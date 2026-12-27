import { describe, expect, it } from "vitest";
import { NpcView, ZoneEntries } from "./npc-view";
import { tile, type Tile } from "../tile";

const VIEWER = tile(10, 10);
const NEAR = tile(12, 12);
const FAR = tile(40, 40);

function npc(name: string, position: Tile): { name: string; position: Tile } {
  return { name, position };
}

type TestNpc = ReturnType<typeof npc>;

function trackedView() {
  const zones = new ZoneEntries();
  const view = new NpcView<TestNpc>(zones);
  const update = (npcs: readonly TestNpc[], viewer: Tile) => {
    zones.update(npcs, 0);
    view.update(npcs, viewer);
  };
  return { view, update };
}

describe("zone entries", () => {
  it("keep the tick an NPC entered its zone while it stays inside", () => {
    const zones = new ZoneEntries();
    const a = npc("a", tile(40, 41));
    zones.update([a], 5);
    a.position = tile(40, 40);
    zones.update([a], 6);
    expect(zones.tickOf(a)).toBe(5);
    a.position = tile(40, 39);
    zones.update([a], 7);
    expect(zones.tickOf(a)).toBe(7);
  });
});

describe("NPC view", () => {
  it("adds NPCs as they come into view", () => {
    const { view, update } = trackedView();
    const [a, b] = [npc("a", NEAR), npc("b", FAR)];
    update([a, b], VIEWER);
    expect(view.order).toEqual([a]);
    b.position = tile(25, 25);
    update([a, b], VIEWER);
    expect(view.order).toEqual([a, b]);
  });

  it("moves an NPC that leaves and comes back to the end", () => {
    const { view, update } = trackedView();
    const [a, b] = [npc("a", NEAR), npc("b", NEAR)];
    update([a, b], VIEWER);
    a.position = FAR;
    update([a, b], VIEWER);
    a.position = NEAR;
    update([a, b], VIEWER);
    expect(view.order).toEqual([b, a]);
  });

  it("orders NPCs coming into view together by when they entered their zone", () => {
    const { view, update } = trackedView();
    const [a, b] = [npc("a", tile(40, 30)), npc("b", tile(40, 41))];
    update([a, b], VIEWER);
    b.position = tile(40, 40);
    update([a, b], VIEWER);
    a.position = tile(40, 40);
    update([a, b], VIEWER);
    update([a, b], tile(30, 30));
    expect(view.order).toEqual([b, a]);
  });

  it("drops NPCs that leave the world", () => {
    const { view, update } = trackedView();
    const [a, b] = [npc("a", NEAR), npc("b", NEAR)];
    update([a, b], VIEWER);
    update([b], VIEWER);
    expect(view.order).toEqual([b]);
  });
});
