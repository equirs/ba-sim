import { describe, expect, it } from "vitest";
import { InputQueue } from "../sim/controller";
import type { GroundItem } from "../sim/ground-items";
import { testGame } from "../sim/test-game";
import { tile } from "../sim/tile";
import { drawnGroundItems, eggLabels, groundStacks, hopperEggLabels, pileLayers } from "./ground-stacks";
import { ITEM_COLORS } from "./palette";

const item = (kind: GroundItem["kind"], x = 30): GroundItem => ({ kind, tile: tile(x, 30), good: false });
const text = (items: GroundItem[]) => eggLabels(items).map(({ runs }) => runs.map((run) => run.text).join(""));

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

describe("hopper egg labels", () => {
  it("show nothing with no eggs loaded", () => {
    expect(hopperEggLabels(testGame().game)).toEqual([]);
  });

  it("show a single egg on every hopper, in its color", () => {
    const { game } = testGame();
    game.cannon.load("green", 1);
    const labels = hopperEggLabels(game);
    expect(labels.map(({ tile: { x, y } }) => `${x},${y}`)).toEqual(["22,34", "41,34"]);
    expect(labels[0]!.runs).toEqual([{ text: "1", color: ITEM_COLORS["green-egg"] }]);
  });

  it("list the shared counts in red, green, blue order", () => {
    const { game } = testGame();
    game.cannon.load("blue", 2);
    game.cannon.load("red", 5);
    expect(hopperEggLabels(game)[0]!.runs.map(({ text }) => text)).toEqual(["5", "2"]);
  });
});
