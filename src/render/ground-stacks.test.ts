import { describe, expect, it } from "vitest";
import { InputQueue } from "../sim/controller";
import type { GroundItem } from "../sim/ground-items";
import { testGame } from "../sim/test-game";
import { tile } from "../sim/tile";
import { drawnGroundItems, eggLabels } from "./ground-stacks";
import { ITEM_COLORS } from "./palette";

const item = (kind: GroundItem["kind"], x = 30): GroundItem => ({ kind, tile: tile(x, 30), good: false });
const text = (items: GroundItem[]) => eggLabels(items).map(({ runs }) => runs.map((run) => run.text).join(""));

describe("egg labels", () => {
  it("leave a single egg without a label", () => {
    expect(eggLabels([item("red-egg")])).toEqual([]);
  });

  it("list counts in red, green, blue order", () => {
    expect(text([item("blue-egg"), item("red-egg"), item("red-egg"), item("green-egg")])).toEqual(["211"]);
  });

  it("leave out colors with no eggs", () => {
    expect(text([item("blue-egg"), item("red-egg")])).toEqual(["11"]);
    expect(text([item("green-egg"), item("green-egg")])).toEqual(["2"]);
  });

  it("color each count by its egg", () => {
    const [label] = eggLabels([item("red-egg"), item("blue-egg")]);
    expect(label!.runs[0]!.color).toBe(ITEM_COLORS["red-egg"]);
    expect(label!.runs[1]!.color).toBe(ITEM_COLORS["blue-egg"]);
  });

  it("group by tile, and ignore other items", () => {
    expect(text([item("red-egg", 30), item("red-egg", 31), item("logs", 30), item("logs", 30)])).toEqual([]);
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
