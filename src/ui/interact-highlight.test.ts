import { describe, expect, it } from "vitest";
import type { Rgba } from "../render/view";
import type { Command, Target } from "../sim/commands";
import type { Game } from "../sim/game";
import {
  clickColor,
  InteractedTarget,
  interactHighlights,
  type HighlightSection,
  type InteractHighlightOptions,
} from "./interact-highlight";

const CYAN: Rgba = { r: 0, g: 255, b: 255, a: 144 };
const RED: Rgba = { r: 255, g: 0, b: 0, a: 144 };
const WHITE: Rgba = { r: 255, g: 255, b: 255, a: 255 };
const SECTION: HighlightSection = { showHover: true, showInteract: true, hoverColor: CYAN, interactColor: RED };
const OPTIONS: InteractHighlightOptions = { objects: SECTION, items: SECTION, borderWidth: 4, feather: 4 };

const DISPENSER: Target = { kind: "dispenser" };
const EAST_TRAP: Target = { kind: "trap", trap: "east" };
const TILE = { x: 3, y: 4 };
const TOFU: Target = { kind: "ground-item", tile: TILE, item: "tofu" };
const interact = (target: Target): Command => ({ type: "interact", target });
const FAR = { x: 9, y: 9 };

function fakeGame(ticks = 0, onGround: readonly string[] = ["tofu"]): Game {
  return { ticks, ground: { at: () => onGround.map((kind) => ({ kind })) } } as unknown as Game;
}

describe("InteractedTarget", () => {
  it("holds a clicked target while the player walks, and clears it on arrival", () => {
    const tracker = new InteractedTarget();
    const game = fakeGame();
    tracker.update(game, [interact(DISPENSER)], FAR, 0);
    expect(tracker.target).toEqual(DISPENSER);
    game.ticks = 1;
    tracker.update(game, [], FAR, 600);
    expect(tracker.target).toEqual(DISPENSER);
    game.ticks = 2;
    tracker.update(game, [], null, 1200);
    expect(tracker.target).toBeNull();
  });

  it("keeps the target through the tick it was clicked on, with no destination yet", () => {
    const tracker = new InteractedTarget();
    tracker.update(fakeGame(), [interact(DISPENSER)], null, 0);
    expect(tracker.target).toEqual(DISPENSER);
  });

  it("clears on a walk or inventory click, but not on a swap", () => {
    for (const click of [
      { type: "walk", target: FAR },
      { type: "drop", slot: 0 },
      { type: "destroy", slot: 0 },
    ] satisfies Command[]) {
      const tracker = new InteractedTarget();
      const game = fakeGame();
      tracker.update(game, [interact(DISPENSER)], FAR, 0);
      tracker.update(game, [interact(DISPENSER), click], FAR, 10);
      expect(tracker.target).toBeNull();
    }
    const tracker = new InteractedTarget();
    const game = fakeGame();
    tracker.update(game, [interact(DISPENSER)], FAR, 0);
    tracker.update(game, [interact(DISPENSER), { type: "swap", from: 0, to: 1 }], FAR, 10);
    expect(tracker.target).toEqual(DISPENSER);
  });

  it("clears a clicked item when it despawns", () => {
    const tracker = new InteractedTarget();
    tracker.update(fakeGame(0, ["tofu"]), [interact(TOFU)], FAR, 0);
    const taken = fakeGame(0, []);
    tracker.update(taken, [], FAR, 10);
    expect(tracker.target).toBeNull();
  });

  it("clears when the game is replaced, e.g. by a rewind", () => {
    const tracker = new InteractedTarget();
    tracker.update(fakeGame(), [interact(DISPENSER)], FAR, 0);
    tracker.update(fakeGame(), [], FAR, 10);
    expect(tracker.target).toBeNull();
  });

  it("restarts the flash for a new click, and not for the same click on later frames", () => {
    const tracker = new InteractedTarget();
    const game = fakeGame();
    const first = interact(DISPENSER);
    tracker.update(game, [first], FAR, 100);
    tracker.update(game, [first], FAR, 150);
    expect(tracker.sinceClick(150)).toBe(50);
    tracker.update(game, [first, interact(DISPENSER)], FAR, 200);
    expect(tracker.sinceClick(200)).toBe(0);
  });
});

describe("interactHighlights", () => {
  const clicked = (target: Target): InteractedTarget => {
    const tracker = new InteractedTarget();
    tracker.update(fakeGame(), [interact(target)], FAR, 0);
    return tracker;
  };
  const AFTER_FLASH = 1000;

  it("draws nothing with the plugin off", () => {
    expect(interactHighlights(DISPENSER, clicked(EAST_TRAP), null, AFTER_FLASH)).toEqual([]);
  });

  it("outlines the hovered target in the hover color", () => {
    expect(interactHighlights(DISPENSER, new InteractedTarget(), OPTIONS, 0)).toEqual([
      { target: DISPENSER, color: CYAN, width: 4, feather: 4 },
    ]);
  });

  it("draws the clicked target after the hovered one, so it goes on top", () => {
    const highlights = interactHighlights(DISPENSER, clicked(EAST_TRAP), OPTIONS, AFTER_FLASH);
    expect(highlights.map(({ target, color }) => [target, color])).toEqual([
      [DISPENSER, CYAN],
      [EAST_TRAP, RED],
    ]);
  });

  it("draws a hovered and clicked target once, as clicked", () => {
    const highlights = interactHighlights(DISPENSER, clicked(DISPENSER), OPTIONS, AFTER_FLASH);
    expect(highlights.map(({ color }) => color)).toEqual([RED]);
  });

  it("falls back to the hover outline when interact outlines are off", () => {
    const options = { ...OPTIONS, objects: { ...SECTION, showInteract: false } };
    const highlights = interactHighlights(DISPENSER, clicked(DISPENSER), options, AFTER_FLASH);
    expect(highlights.map(({ color }) => color)).toEqual([CYAN]);
  });

  it("uses each kind of target's own settings", () => {
    const options = { ...OPTIONS, items: { ...SECTION, showHover: false } };
    expect(interactHighlights(TOFU, new InteractedTarget(), options, 0)).toEqual([]);
    expect(interactHighlights(DISPENSER, new InteractedTarget(), options, 0)).toHaveLength(1);
  });

  it("tells apart traps and ground items when matching the clicked target", () => {
    const west: Target = { kind: "trap", trap: "west" };
    expect(interactHighlights(west, clicked(EAST_TRAP), OPTIONS, AFTER_FLASH)).toHaveLength(2);
    const worms: Target = { kind: "ground-item", tile: TILE, item: "worms" };
    expect(interactHighlights(worms, clicked(TOFU), OPTIONS, AFTER_FLASH)).toHaveLength(2);
  });
});

describe("clickColor", () => {
  it("fades from the hover color to white over 5 cycles of 20 ms, then to the interact color", () => {
    expect(clickColor(CYAN, RED, 0)).toEqual(CYAN);
    expect(clickColor(CYAN, RED, 100)).toEqual(WHITE);
    expect(clickColor(CYAN, RED, 200)).toEqual(RED);
    expect(clickColor(CYAN, RED, 5000)).toEqual(RED);
  });

  it("holds each cycle's color until the next", () => {
    expect(clickColor(CYAN, RED, 19)).toEqual(CYAN);
    expect(clickColor(CYAN, RED, 20).r).toBe(51);
    expect(clickColor(CYAN, RED, 150)).toEqual({ r: 255, g: 153, b: 153, a: 211 });
  });
});
