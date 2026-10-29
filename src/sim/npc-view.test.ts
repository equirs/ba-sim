import { describe, expect, it } from "vitest";
import { NpcView } from "./npc-view";
import { tile, type Tile } from "./tile";

const VIEWER = tile(10, 10);
const NEAR = tile(12, 12);
const FAR = tile(40, 40);

function npc(name: string, position: Tile): { name: string; position: Tile } {
  return { name, position };
}

describe("NPC view", () => {
  it("adds NPCs as they come into view", () => {
    const view = new NpcView();
    const [a, b] = [npc("a", NEAR), npc("b", FAR)];
    view.update([a, b], VIEWER);
    expect(view.order).toEqual([a]);
    b.position = tile(25, 25);
    view.update([a, b], VIEWER);
    expect(view.order).toEqual([a, b]);
  });

  it("moves an NPC that leaves and comes back to the end", () => {
    const view = new NpcView();
    const [a, b] = [npc("a", NEAR), npc("b", NEAR)];
    view.update([a, b], VIEWER);
    a.position = FAR;
    view.update([a, b], VIEWER);
    a.position = NEAR;
    view.update([a, b], VIEWER);
    expect(view.order).toEqual([b, a]);
  });

  it("orders NPCs coming into view together by when they entered their zone", () => {
    const view = new NpcView();
    const [a, b] = [npc("a", tile(40, 30)), npc("b", tile(40, 41))];
    view.update([a, b], VIEWER);
    b.position = tile(40, 40);
    view.update([a, b], VIEWER);
    a.position = tile(40, 40);
    view.update([a, b], VIEWER);
    view.update([a, b], tile(30, 30));
    expect(view.order).toEqual([b, a]);
  });

  it("drops NPCs that leave the world", () => {
    const view = new NpcView();
    const [a, b] = [npc("a", NEAR), npc("b", NEAR)];
    view.update([a, b], VIEWER);
    view.update([b], VIEWER);
    expect(view.order).toEqual([b]);
  });
});
