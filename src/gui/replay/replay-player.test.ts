import { describe, expect, it } from "vitest";
import type { GuiCanvas } from "../gui-canvas";
import { ReplayPlayer, type ReplayHost, type TimedStep } from "./replay-player";
import type { RightClickMenu } from "../right-click-menu";

// a canvas that records where images are drawn
function canvas(drawn: { x: number; y: number }[]): GuiCanvas {
  const ctx = { drawImage: (_image: unknown, x: number, y: number) => drawn.push({ x, y }) };
  const assets = { frames: { cross: Array.from({ length: 8 }, () => ({})) } };
  return { ctx, assets, view: { width: 800, height: 600 } } as unknown as GuiCanvas;
}

const menu = { open: () => {}, close: () => {}, draw: () => {}, pointOnLine: () => null } as unknown as RightClickMenu;

// a menu that records whether it is open
function trackedMenu(): { menu: RightClickMenu; isOpen: () => boolean } {
  let open = false;
  const tracked = {
    ...menu,
    open: () => (open = true),
    close: () => (open = false),
  } as unknown as RightClickMenu;
  return { menu: tracked, isOpen: () => open };
}

const MENU_STEPS: TimedStep[] = [
  { afterMs: 0, step: { kind: "tab", tab: "inventory" } },
  { afterMs: 150, step: { kind: "menu", entries: [], point: { x: 1, y: 2 }, line: 0 } },
  { afterMs: 500, step: { kind: "close-menu" } },
  { afterMs: 500, step: { kind: "cross", point: { x: 1, y: 2 }, red: false } },
];

function host(tabs: string[]): ReplayHost {
  return {
    showTab: (tab) => tabs.push(tab),
    showEmote: () => ({ x: 50, y: 60 }),
    showCross: () => {},
    size: () => ({ width: 800, height: 600 }),
  };
}

describe("replay player", () => {
  it("runs each step once it is due", () => {
    const tabs: string[] = [];
    const player = new ReplayPlayer(menu, host(tabs));
    player.play(
      [
        { afterMs: 0, step: { kind: "tab", tab: "spellbook" } },
        { afterMs: 300, step: { kind: "tab", tab: "inventory" } },
      ],
      1000,
    );
    player.update(1100);
    expect(tabs).toEqual(["spellbook"]);
    player.update(1300);
    expect(tabs).toEqual(["spellbook", "inventory"]);
  });

  it("draws a cross over an interface click and rests the pointer there for a moment", () => {
    const player = new ReplayPlayer(menu, host([]));
    player.play([{ afterMs: 0, step: { kind: "emote", index: 3 } }], 0);
    player.update(0);
    const drawn: { x: number; y: number }[] = [];
    player.drawOver(canvas(drawn), 50, 255);
    expect(drawn).toEqual([{ x: 42, y: 52 }]);
    expect(player.interfacePointer(50)).toEqual({ x: 50, y: 60 });
    expect(player.interfacePointer(400)).toBeNull();
  });

  it("holds a pressed item down briefly", () => {
    const player = new ReplayPlayer(menu, host([]));
    player.play([{ afterMs: 0, step: { kind: "press", slot: 5 } }], 0);
    player.update(0);
    expect(player.held(50)?.slot).toBe(5);
    expect(player.held(200)).toBeNull();
  });

  it("holds a menu opened ahead of its click open until the click", () => {
    const { menu: opened, isOpen } = trackedMenu();
    const player = new ReplayPlayer(opened, host([]));
    expect(player.open(MENU_STEPS, 0)).toBe(true);
    player.update(1000);
    expect(isOpen()).toBe(true);
    expect(player.release(2000)).toBe(true);
    player.update(2000);
    expect(isOpen()).toBe(false);
    expect(player.release(2000)).toBe(false);
  });

  it("closes a held menu when its click won't come", () => {
    const { menu: opened, isOpen } = trackedMenu();
    const player = new ReplayPlayer(opened, host([]));
    player.open(MENU_STEPS, 0);
    player.update(200);
    player.cancel();
    expect(isOpen()).toBe(false);
    expect(player.release(300)).toBe(false);
  });

  it("shows a click that comes before its menu opened ahead as a plain click", () => {
    const { menu: opened, isOpen } = trackedMenu();
    const player = new ReplayPlayer(opened, host([]));
    player.open(MENU_STEPS, 0);
    player.update(100);
    player.show({ kind: "click", command: { type: "tell", call: "worms" }, opened: true }, () => MENU_STEPS, 100);
    player.update(300);
    expect(isOpen()).toBe(true);
    player.update(700);
    expect(isOpen()).toBe(false);
  });

  it("keeps other clicks' steps when a menu opened ahead is cancelled", () => {
    const tabs: string[] = [];
    const player = new ReplayPlayer(menu, host(tabs));
    const tab = MENU_STEPS[0]!.step;
    player.play([{ afterMs: 500, step: tab }], 0);
    player.open([{ afterMs: 0, step: tab }, MENU_STEPS[1]!], 400);
    player.cancel();
    player.update(600);
    expect(tabs).toEqual(["inventory"]);
  });

  it("closes its menu on request, and drops the steps held for an early menu's click", () => {
    const { menu: opened, isOpen } = trackedMenu();
    const player = new ReplayPlayer(opened, host([]));
    player.open(MENU_STEPS, 0);
    player.update(200);
    player.closeMenu();
    expect(isOpen()).toBe(false);
    expect(player.release(300)).toBe(false);
  });

  it("shows the inventory again after another tab, unless a later click opens a tab first", () => {
    const tabs: string[] = [];
    const player = new ReplayPlayer(menu, host(tabs));
    const combat: TimedStep[] = [
      { afterMs: 0, step: { kind: "tab", tab: "combat" } },
      { afterMs: 300, step: { kind: "return" } },
    ];
    player.play(combat, 0);
    player.play(combat, 150);
    player.update(1000);
    expect(tabs).toEqual(["combat", "combat", "inventory"]);
  });

  it("shows the inventory again soon after a replayed cast reopens the spellbook", () => {
    const tabs: string[] = [];
    const player = new ReplayPlayer(menu, host(tabs));
    player.update(0, true);
    player.play([{ afterMs: 0, step: { kind: "cast" } }], 1000);
    player.update(1000);
    player.update(1500, true);
    player.update(1600);
    expect(tabs).toEqual([]);
    player.update(1700);
    expect(tabs).toEqual(["inventory"]);
  });

  it("opens nothing ahead for steps without a menu", () => {
    const tabs: string[] = [];
    const player = new ReplayPlayer(menu, host(tabs));
    expect(player.open([MENU_STEPS[0]!], 0)).toBe(false);
    player.update(100);
    expect(tabs).toEqual([]);
  });
});
