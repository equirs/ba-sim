import { describe, expect, it } from "vitest";
import type { Rgba } from "../../render/view";
import type { Command, Target, UseOn } from "../../sim/commands/commands";
import type { Game } from "../../sim/game";
import type { Player } from "../../sim/player/player";
import type { Tile } from "../../sim/tile";
import {
  clickColor,
  highlightedTarget,
  InteractedTarget,
  interactHighlights,
  type HighlightSection,
  type InteractHighlightOptions,
} from "./interact-highlight";

const CYAN: Rgba = { r: 0, g: 255, b: 255, a: 144 };
const RED: Rgba = { r: 255, g: 0, b: 0, a: 144 };
const WHITE: Rgba = { r: 255, g: 255, b: 255, a: 255 };
const SECTION: HighlightSection = { showHover: true, showInteract: true, hoverColor: CYAN, interactColor: RED };
const OPTIONS: InteractHighlightOptions = {
  npcs: SECTION,
  players: SECTION,
  objects: SECTION,
  items: SECTION,
  borderWidth: 4,
  feather: 4,
};

const DISPENSER = { kind: "dispenser" } as const;
const EAST_TRAP = { kind: "trap", trap: "east" } as const;
const TILE = { x: 3, y: 4 };
const TOFU = { kind: "ground-item", tile: TILE, item: "tofu" } as const;
const interact = (target: Target): Command => ({ type: "interact", target });
const FAR = { x: 9, y: 9 };
const PLAYER = { interaction: null } as Player;

function frame(game: Game, clicks: readonly Command[], destination: Tile | null, player: Player = PLAYER) {
  return { game, player, clicks, destination };
}

function fakeGame(ticks = 0, onGround: readonly string[] = ["tofu"]): Game {
  return {
    ticks,
    layout: { scenery: [] },
    ground: { seenAt: () => onGround.map((kind) => ({ kind })) },
  } as unknown as Game;
}

describe("InteractedTarget", () => {
  it("holds a clicked target while the player walks, and clears it on arrival", () => {
    const tracker = new InteractedTarget();
    const game = fakeGame();
    tracker.update(frame(game, [interact(DISPENSER)], FAR), 0);
    expect(tracker.target).toEqual(DISPENSER);
    game.ticks = 1;
    tracker.update(frame(game, [], FAR), 600);
    expect(tracker.target).toEqual(DISPENSER);
    game.ticks = 2;
    tracker.update(frame(game, [], null), 1200);
    expect(tracker.target).toBeNull();
  });

  it("keeps the target through the tick it was clicked on, with no destination yet", () => {
    const tracker = new InteractedTarget();
    tracker.update(frame(fakeGame(), [interact(DISPENSER)], null), 0);
    expect(tracker.target).toEqual(DISPENSER);
  });

  it("clears on a walk or inventory click, but not on a swap", () => {
    for (const click of [
      { type: "walk", target: FAR },
      { type: "drop", slot: 0 },
      { type: "destroy", slot: 0 },
      { type: "use-item", from: 0, to: 1 },
    ] satisfies Command[]) {
      const tracker = new InteractedTarget();
      const game = fakeGame();
      tracker.update(frame(game, [interact(DISPENSER)], FAR), 0);
      tracker.update(frame(game, [interact(DISPENSER), click], FAR), 10);
      expect(tracker.target).toBeNull();
    }
    const tracker = new InteractedTarget();
    const game = fakeGame();
    tracker.update(frame(game, [interact(DISPENSER)], FAR), 0);
    tracker.update(frame(game, [interact(DISPENSER), { type: "swap", from: 0, to: 1 }], FAR), 10);
    expect(tracker.target).toEqual(DISPENSER);
  });

  it("holds an NPC with no path left until the interaction ends", () => {
    const tracker = new InteractedTarget();
    const game = fakeGame();
    const feed: Target = { kind: "healer", id: 2, food: "poisoned-meat" };
    const feeding = { interaction: feed } as Player;
    tracker.update(frame(game, [interact(feed)], null, feeding), 0);
    game.ticks = 2;
    tracker.update(frame(game, [], null, feeding), 1200);
    expect(tracker.target).toEqual({ kind: "healer", id: 2 });
    tracker.update(frame(game, [], null), 1300);
    expect(tracker.target).toBeNull();
  });

  it("holds an attacked fighter as an NPC until the attack ends", () => {
    const tracker = new InteractedTarget();
    const game = fakeGame();
    const attack: Target = { kind: "attack", npc: "fighter", id: 3 };
    const attacking = { interaction: attack } as Player;
    tracker.update(frame(game, [interact(attack)], null, attacking), 0);
    game.ticks = 2;
    tracker.update(frame(game, [], null, attacking), 1200);
    expect(tracker.target).toEqual({ kind: "fighter", id: 3 });
    tracker.update(frame(game, [], null), 1300);
    expect(tracker.target).toBeNull();
  });

  it("tracks what an item is used on", () => {
    const tracker = new InteractedTarget();
    const on = { kind: "object", id: 20150, name: "Healer spring", tile: TILE, width: 1, height: 1 } as const;
    tracker.update(frame(fakeGame(), [interact({ kind: "use", item: "vial", on })], FAR), 0);
    expect(tracker.target).toEqual(on);
  });

  it("clears a clicked item when it despawns", () => {
    const tracker = new InteractedTarget();
    tracker.update(frame(fakeGame(0, ["tofu"]), [interact(TOFU)], FAR), 0);
    const taken = fakeGame(0, []);
    tracker.update(frame(taken, [], FAR), 10);
    expect(tracker.target).toBeNull();
  });

  it("clears when the game is replaced, e.g. by a rewind", () => {
    const tracker = new InteractedTarget();
    tracker.update(frame(fakeGame(), [interact(DISPENSER)], FAR), 0);
    tracker.update(frame(fakeGame(), [], FAR), 10);
    expect(tracker.target).toBeNull();
  });

  it("restarts the flash for a new click, and not for the same click on later frames", () => {
    const tracker = new InteractedTarget();
    const game = fakeGame();
    const first = interact(DISPENSER);
    tracker.update(frame(game, [first], FAR), 100);
    tracker.update(frame(game, [first], FAR), 150);
    expect(tracker.sinceClick(150)).toBe(50);
    tracker.update(frame(game, [first, interact(DISPENSER)], FAR), 200);
    expect(tracker.sinceClick(200)).toBe(0);
  });
});

describe("highlightedTarget", () => {
  it("drops what a click does there, so the outline finds the model", () => {
    expect(highlightedTarget({ kind: "dispenser", take: "tofu" })).toEqual({ kind: "dispenser" });
    expect(highlightedTarget({ kind: "healer-dispenser", take: "vial" })).toEqual({ kind: "healer-dispenser" });
    expect(highlightedTarget({ kind: "healer", id: 1, food: "poisoned-tofu" })).toEqual({ kind: "healer", id: 1 });
    expect(highlightedTarget({ kind: "use", item: "vial", on: { kind: "runner", id: 3 } })).toEqual({
      kind: "runner",
      id: 3,
    });
  });

  it("names click-only targets as their models do", () => {
    expect(highlightedTarget({ kind: "attack", npc: "ranger", id: 2 })).toEqual({ kind: "ranger", id: 2 });
    expect(highlightedTarget({ kind: "hopper", tile: TILE })).toEqual({ kind: "egg-hopper", tile: TILE });
    expect(highlightedTarget({ kind: "converter" })).toEqual({ kind: "converter" });
    expect(highlightedTarget({ kind: "attacker-dispenser" })).toEqual({ kind: "attacker-dispenser" });
  });
});

describe("interactHighlights", () => {
  const clicked = (target: Target & UseOn): InteractedTarget => {
    const tracker = new InteractedTarget();
    tracker.update(frame(fakeGame(), [interact(target)], FAR), 0);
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
