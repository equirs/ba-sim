import { describe, expect, it } from "vitest";
import { InputQueue } from "../../sim/controller";
import { DIVINE_TICKS } from "../../sim/items/potions";
import { testGame } from "../../sim/test-game";
import { tile } from "../../sim/tile";
import type { GuiAssets } from "../gui-assets";
import { boostInfoBoxes, boostsOf } from "./boosts";
import { divineTimers } from "./divine-timers";

const ICON = { width: 25, height: 25 } as ImageBitmap;
const assets = {
  skillIcons: new Map([["attack", ICON]]),
  items: { "divine-super-combat-4": ICON, "divine-ranging-4": ICON },
} as unknown as GuiAssets;

function pottedAttacker() {
  const { game } = testGame({ attackersPotted: true });
  return game.addPlayer(tile(24, 46), "attacker", new InputQueue());
}

describe("Boosts Information", () => {
  it("lists the boosted skills in RuneLite's skill order", () => {
    expect(boostsOf(pottedAttacker(), 0)).toEqual([
      { skill: "attack", level: 118 },
      { skill: "defence", level: 118 },
      { skill: "strength", level: 118 },
      { skill: "ranged", level: 112 },
    ]);
  });

  it("lists nothing once the boosts run out", () => {
    expect(boostsOf(pottedAttacker(), DIVINE_TICKS)).toEqual([]);
  });

  it("leaves out infoboxes for skills without an icon", () => {
    const boxes = boostInfoBoxes(assets, boostsOf(pottedAttacker(), 0));
    expect(boxes.map(({ text, color }) => [text, color])).toEqual([["118", "#00ff00"]]);
  });
});

describe("Timers & Buffs", () => {
  it("counts each divine potion's time down from 5:00", () => {
    const player = pottedAttacker();
    expect(divineTimers(assets, player, 0, 0).map(({ text }) => text)).toEqual(["5:00", "5:00"]);
    expect(divineTimers(assets, player, 1, 0.5).map(({ text }) => text)).toEqual(["4:59", "4:59"]);
  });

  it("turns red under 30 seconds and goes when the boost runs out", () => {
    const player = pottedAttacker();
    const [early] = divineTimers(assets, player, DIVINE_TICKS - 51, 0);
    const [late] = divineTimers(assets, player, DIVINE_TICKS - 49, 0);
    expect([early?.text, early?.color, late?.text, late?.color]).toEqual(["0:30", "#ffffff", "0:29", "#ff0000"]);
    expect(divineTimers(assets, player, DIVINE_TICKS, 0)).toEqual([]);
  });
});
