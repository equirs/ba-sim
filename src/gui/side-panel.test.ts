import { describe, expect, it } from "vitest";
import { inSidePanel, slotAt, tabAt, tabStoneOptions } from "./side-panel";
import { sidePanelLayout } from "./side-panel-layout";

describe("classic side panel", () => {
  const view = { width: 1040, height: 750 };
  const layout = sidePanelLayout("classic", view, "stone");
  const [x, y] = [1040 - 241, 750 - 335];

  it("sits in the view's bottom-right corner", () => {
    expect(inSidePanel(layout, { x: x - 1, y }, true)).toBe(false);
    expect(inSidePanel(layout, { x, y }, true)).toBe(true);
    expect(inSidePanel(layout, { x: 1039, y: 749 }, true)).toBe(true);
  });

  it("has no border, and keeps its tabs open", () => {
    expect(layout.border).toEqual([]);
    expect(layout.tabsClose).toBe(false);
  });

  it("finds inventory slots row by row, 36 by 32 pixels every 42 by 36", () => {
    expect(slotAt(layout, { x: x + 41, y: y + 45 })).toBe(0);
    expect(slotAt(layout, { x: x + 41 + 42 * 3 + 35, y: y + 45 })).toBe(3);
    expect(slotAt(layout, { x: x + 41, y: y + 45 + 36 * 6 + 31 })).toBe(24);
  });

  it("misses the gaps between slots and the panel's edges", () => {
    expect(slotAt(layout, { x: x + 41 + 37, y: y + 45 })).toBeNull();
    expect(slotAt(layout, { x: x + 41, y: y + 45 + 33 })).toBeNull();
    expect(slotAt(layout, { x: x + 10, y: y + 10 })).toBeNull();
  });

  it("finds the tab icons the sim has", () => {
    expect(tabAt(layout, { x: x + 4, y })).toBe("combat");
    expect(tabAt(layout, { x: x + 104, y })).toBe("inventory");
    expect(tabAt(layout, { x: x + 137, y })).toBe("equipment");
    expect(tabAt(layout, { x: x + 170, y: y + 298 + 35 })).toBe("emotes");
    expect(tabAt(layout, { x: x + 38, y })).toBeNull();
  });

  it("takes clicks on the end tabs' wider stones, which light with their own sprites", () => {
    expect(tabAt(layout, { x, y })).toBe("combat");
    expect(tabAt(layout, { x: x + 240, y })).toBe("spellbook");
    expect(layout.tabs.combat).toEqual({ x, y, width: 38, height: 36, selected: 1026 });
    expect(layout.tabs.spellbook).toEqual({ x: x + 203, y, width: 38, height: 36, selected: 1027 });
    expect(layout.tabs.emotes).toEqual({ x: x + 170, y: y + 298, width: 33, height: 36, selected: 1030 });
  });
});

describe("modern side panel", () => {
  const wide = { width: 948, height: 750 };
  const narrow = { width: 947, height: 750 };

  it("joins the tabs in one row along the bottom in a wide view", () => {
    const layout = sidePanelLayout("modern", wide, "stone");
    expect(layout.tabs.inventory).toMatchObject({ x: 948 - 429 + 99, y: 750 - 36 });
    expect(layout.tabs.emotes).toMatchObject({ x: 948 - 66, y: 750 - 36 });
    expect(layout.content).toEqual({ x: 948 - 204 + 7, y: 750 - 36 - 275 + 7 });
  });

  it("stacks the tabs in two rows in a narrow view", () => {
    const layout = sidePanelLayout("modern", narrow, "stone");
    expect(layout.tabs.inventory).toMatchObject({ x: 947 - 231 + 99, y: 750 - 72 });
    expect(layout.tabs.emotes).toMatchObject({ x: 947 - 66, y: 750 - 36 });
    expect(layout.content).toEqual({ x: 947 - 204 + 7, y: 750 - 72 - 275 + 7 });
  });

  it("finds tabs and inventory slots from the panel's place", () => {
    const layout = sidePanelLayout("modern", wide, "stone");
    expect(tabAt(layout, layout.tabs.emotes)).toBe("emotes");
    expect(tabAt(layout, layout.tabs.inventory)).toBe("inventory");
    expect(slotAt(layout, { x: layout.content.x + 16, y: layout.content.y + 8 })).toBe(0);
  });

  it("lets clicks through beside the panel, above the tab rows", () => {
    const layout = sidePanelLayout("modern", wide, "stone");
    const panelLeft = 948 - 204;
    const panelTop = 750 - 36 - 275;
    expect(inSidePanel(layout, { x: panelLeft, y: panelTop }, true)).toBe(true);
    expect(inSidePanel(layout, { x: panelLeft - 1, y: panelTop }, true)).toBe(false);
    expect(inSidePanel(layout, { x: 948 - 429, y: 750 - 1 }, true)).toBe(true);
    expect(inSidePanel(layout, { x: 948 - 430, y: 750 - 1 }, true)).toBe(false);
  });

  it("lets clicks through the panel's area with its tab closed, but not the tab rows", () => {
    const layout = sidePanelLayout("modern", wide, "stone");
    expect(layout.tabsClose).toBe(true);
    expect(inSidePanel(layout, { x: 948 - 100, y: 750 - 100 }, true)).toBe(true);
    expect(inSidePanel(layout, { x: 948 - 100, y: 750 - 100 }, false)).toBe(false);
    expect(inSidePanel(layout, { x: 948 - 100, y: 750 - 1 }, false)).toBe(true);
  });

  it("covers the logout button", () => {
    const layout = sidePanelLayout("modern", wide, "stone");
    expect(inSidePanel(layout, { x: 948 - 3, y: 2 }, false)).toBe(true);
    expect(inSidePanel(layout, { x: 948 - 1, y: 2 }, false)).toBe(false);
  });

  it("frames the panel with corners, and edges whose 7 visible pixels meet its rim", () => {
    const { panel, border } = sidePanelLayout("modern", wide, "stone");
    const { x, y, width, height } = panel;
    expect(border).toHaveLength(8);
    expect(border).toContainEqual({ sprite: 824, x, y, width: 32, height: 32 });
    expect(border).toContainEqual({ sprite: 827, x: x + width - 32, y: y + height - 32, width: 32, height: 32 });
    // the sprites' visible pixels start 13 in and end 20 in
    const top = border.find((piece) => piece.sprite === 820)!;
    const bottom = border.find((piece) => piece.sprite === 822)!;
    const left = border.find((piece) => piece.sprite === 821)!;
    const right = border.find((piece) => piece.sprite === 823)!;
    expect(top.y + 13).toBe(y);
    expect(bottom.y + 20).toBe(y + height);
    expect(left.x + 13).toBe(x);
    expect(right.x + 20).toBe(x + width);
    expect([top.x, top.width]).toEqual([x + 32, width - 64]);
    expect([left.y, left.height]).toEqual([y + 32, height - 64]);
  });

  it("puts each icon on its own stone, with none on the bottom row's first", () => {
    const { icons, tabs } = sidePanelLayout("modern", narrow, "stone");
    expect(icons).toHaveLength(13);
    expect(icons).not.toContainEqual(expect.objectContaining({ x: 947 - 231, y: 750 - 36 }));
    expect(icons).toContainEqual({ sprite: 900, x: tabs.inventory.x, y: tabs.inventory.y });
    expect(icons).toContainEqual({ sprite: 909, x: tabs.emotes.x, y: tabs.emotes.y });
  });

  it("shrinks the panel for the steel border, with the content still centered", () => {
    const { panel, content, background } = sidePanelLayout("modern", wide, "steel");
    expect(panel).toEqual({ x: 948 - 202, y: 750 - 36 - 273, width: 202, height: 273 });
    expect(content).toEqual({ x: panel.x + 6, y: panel.y + 6 });
    expect(background).toEqual({ x: panel.x + 1, y: panel.y + 1, width: 200, height: 271 });
  });

  it("frames the panel with steel corners, and edges whose 6 visible pixels meet its rim", () => {
    const { panel, border } = sidePanelLayout("modern", wide, "steel");
    const { x, y, width, height } = panel;
    expect(border).toHaveLength(8);
    expect(border).toContainEqual({ sprite: 310, x, y, width: 25, height: 30 });
    expect(border).toContainEqual({ sprite: 313, x: x + width - 25, y: y + height - 30, width: 25, height: 30 });
    // the sprites' visible pixels start 15 in and end 21 in
    const top = border.find((piece) => piece.sprite === 314)!;
    const bottom = border.find((piece) => piece.sprite === 173)!;
    const left = border.find((piece) => piece.sprite === 172)!;
    const right = border.find((piece) => piece.sprite === 315)!;
    expect(top.y + 15).toBe(y);
    expect(bottom.y + 21).toBe(y + height);
    expect(left.x + 15).toBe(x);
    expect(right.x + 21).toBe(x + width);
    expect([top.x, top.width]).toEqual([x + 25, width - 50]);
    expect([left.y, left.height]).toEqual([y + 30, height - 60]);
  });

  it("keeps the tab rows where they are for either border", () => {
    const stone = sidePanelLayout("modern", wide, "stone");
    const steel = sidePanelLayout("modern", wide, "steel");
    expect(steel.tabs).toEqual(stone.tabs);
    expect(steel.icons).toEqual(stone.icons);
  });
});

describe("classic side panel border", () => {
  it("ignores the border style", () => {
    const view = { width: 1040, height: 750 };
    expect(sidePanelLayout("classic", view, "steel")).toEqual(sidePanelLayout("classic", view, "stone"));
  });
});

describe("tab stone options", () => {
  it("names each tab as the client does, the first option pressing it", () => {
    let pressed = 0;
    const options = tabStoneOptions("spellbook", () => pressed++);
    expect(options.map(({ action }) => action)).toEqual(["Magic", "Disable spell filtering"]);
    options.forEach((option) => option.act?.());
    expect(pressed).toBe(1);
    expect(tabStoneOptions("equipment", () => {}).map(({ action }) => action)).toEqual(["Worn Equipment"]);
  });
});
