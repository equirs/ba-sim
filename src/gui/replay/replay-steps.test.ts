import { describe, expect, it } from "vitest";
import type { Command } from "../../sim/commands/commands";
import type { ItemKind } from "../../sim/items/items";
import { itemOptions } from "../../ui/menus/item-options";
import type { MenuOption } from "../../ui/menus/menu-options";
import { EMOTES } from "../tabs/emote-list";
import type { TimedStep } from "./replay-player";
import { middleOf, replaySteps, type ReplaySurface } from "./replay-steps";

const SCENE = { x: 300, y: 200 };
const FEED: Command = { type: "interact", target: { kind: "healer", id: 2, food: "poisoned-tofu" } };
const SLOTS: (ItemKind | null)[] = ["healer-horn", null, null, "poisoned-tofu", ...Array<null>(24).fill(null)];

const option = (action: string, command: Command | null): MenuOption => ({ action, target: null, command });

// a healer whose interfaces put every option at one point, and the scene's options at another, shifted or not
function surface(
  sceneOptions: readonly MenuOption[],
  found: Record<string, MenuOption[]> = {},
  shifted: readonly MenuOption[] = sceneOptions,
): ReplaySurface {
  return {
    scenePoint: SCENE,
    sceneOptions: (_point, _used, shift) => (shift ? shifted : sceneOptions),
    slots: SLOTS,
    role: "healer",
    slotCenter: (slot) => ({ x: 600 + slot, y: 400 }),
    slotOptions: (slot, shift) => itemOptions(SLOTS, slot, shift),
    find: (where, match) => ((found[where] ?? []).some(match) ? { x: 10, y: 20 } : null),
  };
}

const kinds = (steps: readonly TimedStep[]) => steps.map(({ afterMs, step }) => `${afterMs} ${step.kind}`);

describe("replay steps", () => {
  it("select the food, then left-click the healer when its feed is the top option", () => {
    const steps = replaySteps(FEED, surface([option("Use", FEED)]));
    expect(kinds(steps)).toEqual(["0 tab", "0 select", "150 cross", "150 select"]);
    expect(steps[1]!.step).toEqual({ kind: "select", slot: 3, spell: null });
    expect(steps[2]!.step).toEqual({ kind: "cross", point: SCENE, red: true });
  });

  it("open the right-click menu on the feed's line when another option is on top", () => {
    const steps = replaySteps(FEED, surface([option("Use", null), option("Use", FEED)]));
    expect(kinds(steps)).toEqual(["0 tab", "0 select", "150 menu", "500 close-menu", "500 cross", "500 select"]);
    expect(steps[2]!.step).toMatchObject({ kind: "menu", point: SCENE, line: 1 });
  });

  it("match a ctrl-click to its option", () => {
    const walk: Command = { type: "walk", target: { x: 30, y: 30 } };
    const steps = replaySteps({ ...walk, ctrl: true }, surface([option("Use", null), option("Walk here", walk)]));
    expect(steps[0]!.step).toMatchObject({ kind: "menu", line: 1 });
  });

  it("shift-click a walk that shift puts on top", () => {
    const walk: Command = { type: "walk", target: { x: 30, y: 30 } };
    const [take, walkHere] = [option("Take", null), option("Walk here", walk)];
    const steps = replaySteps(walk, surface([take, walkHere], {}, [walkHere, take]));
    expect(steps.map(({ step }) => step)).toEqual([{ kind: "cross", point: SCENE, red: false }]);
  });

  it("shift-click to destroy food", () => {
    const steps = replaySteps({ type: "destroy", slot: 3 }, surface([]));
    expect(kinds(steps)).toEqual(["0 tab", "150 press"]);
  });

  it("call through the horn's right-click menu", () => {
    const steps = replaySteps({ type: "tell", call: "worms" }, surface([]));
    expect(kinds(steps)).toEqual(["0 tab", "150 menu", "500 close-menu"]);
    expect(steps[1]!.step).toMatchObject({ point: { x: 600, y: 400 } });
  });

  it("left-click the top call, unless the menu opens before the call is known", () => {
    const tell: Command = { type: "tell", call: "tofu" };
    expect(kinds(replaySteps(tell, surface([])))).toEqual(["0 tab", "150 press"]);
    const early = replaySteps(tell, surface([]), true);
    expect(early[1]!.step).toMatchObject({ kind: "menu", line: 0 });
  });

  it("cast from the spellbook, back in the inventory for the item", () => {
    const cast = option("Cast", null);
    const spellbook = [{ ...cast, selectSpell: "low" } as const];
    const steps = replaySteps({ type: "alch", spell: "low", slot: 0 }, surface([], { spellbook }));
    expect(steps.map(({ afterMs, step }) => `${afterMs} ${step.kind === "tab" ? step.tab : step.kind}`)).toEqual([
      "0 cast",
      "0 spellbook",
      "150 interface",
      "150 select",
      "300 inventory",
      "450 press",
      "450 select",
    ]);
  });

  it("pick a style on the combat tab", () => {
    const style: Command = { type: "attack-style", button: 1 };
    const steps = replaySteps(style, surface([], { combat: [option("Lunge", style)] }));
    expect(steps.map(({ step }) => step)).toEqual([
      { kind: "tab", tab: "combat" },
      { kind: "interface", point: { x: 10, y: 20 } },
      { kind: "return" },
    ]);
  });

  it("click a prayer on the prayer tab", () => {
    const prayer: Command = { type: "prayer", prayer: "Smite" };
    const steps = replaySteps(prayer, surface([], { prayer: [option("Activate", prayer)] }));
    expect(steps.map(({ step }) => step)).toEqual([
      { kind: "tab", tab: "prayer" },
      { kind: "interface", point: { x: 10, y: 20 } },
      { kind: "return" },
    ]);
  });

  it("click the Uri transform on the emotes tab", () => {
    const steps = replaySteps({ type: "emote", emote: "uri-transform" }, surface([]));
    const index = EMOTES.findIndex(({ name }) => name === "Uri transform");
    expect(steps.map(({ step }) => step)).toEqual([
      { kind: "tab", tab: "emotes" },
      { kind: "emote", index },
      { kind: "return" },
    ]);
  });

  it("click the launcher's line in the chatbox", () => {
    const fire: Command = { type: "fire", egg: "red", at: "runner" };
    const steps = replaySteps(fire, surface([], { chatbox: [option("Explosive egg", fire)] }));
    expect(steps.map(({ step }) => step)).toEqual([{ kind: "interface", point: { x: 10, y: 20 } }]);
  });
});

describe("replayed dialogs", () => {
  const close: Command = { type: "close-interface" };
  const dialog = surface([], { chatbox: [option("Continue", close)] });

  it("click the continue line", () => {
    expect(replaySteps(close, dialog).map(({ step }) => step)).toEqual([
      { kind: "interface", point: { x: 10, y: 20 } },
    ]);
  });

  it("show no click for Escape", () => {
    expect(replaySteps({ ...close, escape: true }, dialog)).toEqual([]);
  });
});

describe("middleOf", () => {
  it("returns the middle of the points that pass", () => {
    const area = { x: 0, y: 0, width: 30, height: 30 };
    expect(middleOf(area, ({ x, y }) => x >= 9 && x <= 15 && y >= 3 && y <= 9)).toEqual({ x: 12, y: 6 });
    expect(middleOf(area, () => false)).toBeNull();
  });
});
