import { describe, expect, it } from "vitest";
import type { Command } from "../../sim/commands/commands";
import { PRAYERS } from "../../sim/wave/prayers";
import { litPrayers, PrayerTab, TooltipTimer } from "./prayer-tab";

const content = { x: 100, y: 200 };
const font = { width: (text: string) => text.length * 5 };
const tab = new PrayerTab({ plain11: font, plain12: font });
const click = (prayer: (typeof PRAYERS)[number]): Command => ({ type: "prayer", prayer });

describe("prayer tab", () => {
  it("lays out buttons in 5 columns 37 pixels apart from (4, 9)", () => {
    const [first] = tab.optionsAt(content, { x: 104, y: 209 }, new Set());
    expect(first?.target?.name).toBe("Thick Skin");
    const [fifth] = tab.optionsAt(content, { x: 104 + 4 * 37 + 33, y: 209 + 33 }, new Set());
    expect(fifth?.target?.name).toBe("Mystic Will");
    const [sixth] = tab.optionsAt(content, { x: 104, y: 209 + 37 }, new Set());
    expect(sixth?.target?.name).toBe("Rock Skin");
  });

  it("misses the gaps between buttons", () => {
    expect(tab.optionsAt(content, { x: 104 + 34, y: 209 }, new Set())).toEqual([]);
    expect(tab.optionsAt(content, { x: 104, y: 209 + 34 }, new Set())).toEqual([]);
  });

  it("puts unlocked alternates in their base prayer's place", () => {
    expect(PRAYERS.indexOf("Deadeye")).toBe(PRAYERS.indexOf("Protect from Melee") + 1);
    expect(PRAYERS.indexOf("Zeal")).toBe(PRAYERS.indexOf("Chivalry") + 1);
  });

  it("deactivates a lit prayer", () => {
    const [option] = tab.optionsAt(content, { x: 104, y: 209 }, new Set(["Thick Skin"]));
    expect(option?.action).toBe("Deactivate");
    expect(option?.command).toEqual(click("Thick Skin"));
  });

  it("lights prayers clicked an odd number of times", () => {
    const lit = litPrayers([click("Smite"), click("Rigour"), click("Smite")]);
    expect([...lit]).toEqual(["Rigour"]);
  });
});

describe("prayer tooltip", () => {
  it("shows after 500 ms over a button", () => {
    const timer = new TooltipTimer();
    for (let now = 0; now < 500; now += 20) {
      expect(timer.update("Smite", now)).toBeNull();
    }
    expect(timer.update("Smite", 500)).toBe("Smite");
    expect(timer.update("Smite", 520)).toBe("Smite");
  });

  it("shows the next button's tooltip at once, but not after a pause", () => {
    const timer = new TooltipTimer();
    for (let now = 0; now <= 500; now += 20) {
      timer.update("Smite", now);
    }
    expect(timer.update(null, 600)).toBeNull();
    expect(timer.update("Rigour", 680)).toBe("Rigour");
    timer.update(null, 700);
    expect(timer.update("Augury", 1000)).toBeNull();
  });
});
