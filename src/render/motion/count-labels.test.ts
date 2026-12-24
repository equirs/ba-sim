import { describe, expect, it } from "vitest";
import { InputQueue } from "../../sim/controller";
import type { GroundItem } from "../../sim/items/ground-items";
import { testGame } from "../../sim/test-game";
import type { Player } from "../../sim/player/player";
import { tile } from "../../sim/tile";
import { bagEggRuns, eggLabels, foodLabels, hopperEggLabels, tileLabels, type CountLabel } from "./count-labels";
import { ITEM_COLORS, PALETTE } from "../palette";

const item = (kind: GroundItem["kind"], x = 30, good = false): GroundItem => ({ kind, tile: tile(x, 30), good });
const texts = (labels: CountLabel[]) => labels.map(({ runs }) => runs.map((run) => run.text).join(""));
const text = (items: GroundItem[]) => texts(eggLabels(items));

describe("egg labels", () => {
  it("leave a single egg without a label by default", () => {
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

  it("label a single egg when asked", () => {
    expect(texts(eggLabels([item("red-egg")], true))).toEqual(["1"]);
  });
});

describe("food labels", () => {
  it("count good food in green, then bad food in red, across kinds", () => {
    const [label] = foodLabels([item("tofu", 30, true), item("worms", 30, true), item("crackers")]);
    expect(label!.runs).toEqual([
      { text: "2", color: PALETTE.goodFood },
      { text: "1", color: PALETTE.badFood },
    ]);
  });

  it("leave out a count of none", () => {
    expect(foodLabels([item("tofu"), item("tofu")])[0]!.runs).toEqual([{ text: "2", color: PALETTE.badFood }]);
  });

  it("label a single food only when asked, and ignore other items", () => {
    expect(foodLabels([item("tofu"), item("logs"), item("red-egg")])).toEqual([]);
    expect(texts(foodLabels([item("tofu", 30, true)], true))).toEqual(["1"]);
  });
});

describe("tile labels", () => {
  const options = {
    labelGroundItems: true,
    labelDefenderFood: true,
    labelCollectorEggs: true,
    labelSingleItems: false,
  };

  it("count food for the defender and eggs for the collector", () => {
    const { game } = testGame();
    const collector = game.addPlayer(tile(30, 30), "collector", new InputQueue());
    [item("tofu"), item("tofu"), item("red-egg", 31), item("red-egg", 31)].forEach((it) => game.ground.add(it));
    expect(tileLabels(game, game.defender, options)).toMatchObject({
      labels: [{ tile: tile(30, 30) }],
    });
    expect(tileLabels(game, collector, options)).toMatchObject({
      labels: [{ tile: tile(31, 30) }],
    });
    expect(tileLabels(game, game.defender, { ...options, labelDefenderFood: false }).labels).toEqual([]);
  });

  it("leave stack counts to items without a tile label, and to the plugin being on", () => {
    const { game } = testGame();
    const collector = game.addPlayer(tile(30, 30), "collector", new InputQueue());
    const counted = (player: Player, labelGroundItems: boolean) => {
      const { countsKind } = tileLabels(game, player, { ...options, labelDefenderFood: false, labelGroundItems });
      return (["tofu", "logs", "red-egg"] as const).filter(countsKind);
    };
    expect(counted(game.defender, true)).toEqual(["logs"]);
    expect(counted(collector, true)).toEqual(["tofu", "logs"]);
    expect(counted(game.defender, false)).toEqual([]);
    expect(counted(collector, false)).toEqual([]);
  });
});

describe("hopper egg labels", () => {
  it("show nothing with no eggs loaded", () => {
    expect(hopperEggLabels(testGame().game, null)).toEqual([]);
  });

  it("show a single egg on every hopper, in its color", () => {
    const { game } = testGame();
    game.cannon.load("green", 1);
    const labels = hopperEggLabels(game, game.defender);
    expect(labels.map(({ tile: { x, y } }) => `${x},${y}`)).toEqual(["22,34", "41,34"]);
    expect(labels[0]!.runs).toEqual([{ text: "1", color: ITEM_COLORS["green-egg"] }]);
  });

  it("list the shared counts in red, green, blue order", () => {
    const { game } = testGame();
    game.cannon.load("blue", 2);
    game.cannon.load("red", 5);
    expect(hopperEggLabels(game, game.defender)[0]!.runs.map(({ text }) => text)).toEqual(["5", "2"]);
  });
});

describe("bag egg counts", () => {
  it("list counts in red, green, blue order, spaced apart in each egg's color", () => {
    expect(bagEggRuns(["blue-egg", "red-egg", "blue-egg"])).toEqual([
      { text: "1 ", color: ITEM_COLORS["red-egg"] },
      { text: "2", color: ITEM_COLORS["blue-egg"] },
    ]);
  });

  it("show nothing for an empty bag", () => {
    expect(bagEggRuns([])).toEqual([]);
  });
});
