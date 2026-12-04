import { describe, expect, it } from "vitest";
import { loadoutItems } from "../../sim/player/attacker-loadout";
import { LoadoutList } from "./loadout-list";

// twice the main's items, in rows of 9 with 5 shown
const ITEMS = [...loadoutItems("main"), ...loadoutItems("main")];
const LAST_TOP_ROW = Math.ceil(ITEMS.length / 9) - 5;
// the first icon, the scrollbar's arrows, and its track's top and bottom, in the main modal slot
const FIRST_ICON = { x: 45, y: 54 };
const UP = { x: 470, y: 50 };
const DOWN = { x: 470, y: 240 };
const TRACK_TOP = 62;
const TRACK_BOTTOM = 225;

function firstShown(list: LoadoutList, row: number): void {
  expect(list.itemAt(FIRST_ICON)).toBe(ITEMS[row * 9]);
}

describe("loadout list", () => {
  it("scrolls a row per arrow press, within the list", () => {
    const list = new LoadoutList(ITEMS);
    expect(list.pressScrollbar(UP)).toBe(true);
    firstShown(list, 0);
    list.pressScrollbar(DOWN);
    list.pressScrollbar(DOWN);
    firstShown(list, 2);
    expect(list.pressScrollbar(FIRST_ICON)).toBe(false);
  });

  it("moves the thumb's middle to a track press, then drags it until released", () => {
    const list = new LoadoutList(ITEMS);
    list.pressScrollbar({ x: 470, y: TRACK_BOTTOM });
    firstShown(list, LAST_TOP_ROW);
    list.dragThumb({ x: 470, y: TRACK_TOP });
    firstShown(list, 0);
    list.releaseThumb();
    list.dragThumb({ x: 470, y: TRACK_BOTTOM });
    firstShown(list, 0);
  });
});
