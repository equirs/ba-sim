import { describe, expect, it } from "vitest";
import { InputQueue } from "../../sim/controller";
import type { GroundItem } from "../../sim/items/ground-items";
import { testGame } from "../../sim/test-game";
import { tile } from "../../sim/tile";
import { drawnGroundItems, groundStacks, pileLayers } from "./ground-stacks";

const item = (kind: GroundItem["kind"], x = 30): GroundItem => ({ kind, tile: tile(x, 30), good: false });

describe("pile models", () => {
  const drawnKinds = (items: GroundItem[]) =>
    [...pileLayers(groundStacks(items))].sort(([, a], [, b]) => a - b).map(([{ kind }]) => kind);

  it("draw the priciest kind, then the next two kinds to land", () => {
    expect(drawnKinds([item("crackers"), item("tofu"), item("worms"), item("logs"), item("red-egg")])).toEqual([
      "red-egg",
      "crackers",
      "tofu",
    ]);
  });

  it("draw the oldest kind first when prices tie", () => {
    expect(drawnKinds([item("worms"), item("crackers"), item("worms")])).toEqual(["worms", "crackers"]);
  });

  it("pick each tile's models apart", () => {
    const layers = pileLayers(groundStacks([item("tofu"), item("crackers", 31), item("worms")]));
    expect([...layers].map(([{ kind }, layer]) => `${kind} ${layer}`)).toEqual(["tofu 0", "worms 1", "crackers 0"]);
  });
});

describe("drawn floor items", () => {
  it("include eggs only for the collector", () => {
    const { game } = testGame();
    const collector = game.addPlayer(tile(30, 30), "collector", new InputQueue());
    game.ground.add(item("red-egg"));
    expect(drawnGroundItems(game, collector).some(({ kind }) => kind === "red-egg")).toBe(true);
    expect(drawnGroundItems(game, game.defender).some(({ kind }) => kind === "red-egg")).toBe(false);
  });
});
