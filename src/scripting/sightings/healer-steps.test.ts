import { describe, expect, it } from "vitest";
import type { Tile } from "../../ba-sim/core/api";
import { firstHealer, hiddenDefender } from "../../sim/penance/healers/healer-test-game";
import type { Healer } from "../../sim/penance/healers/healer";
import { tile } from "../../sim/tile";
import { GameView } from "../views/game-view";

// the defender's view of the wave's first healer, which stepped west onto (43,40) and heads for (30,30)
function seenHealer(change: (healer: Healer, tick: number) => void): Tile {
  const game = hiddenDefender();
  const healer = firstHealer(game);
  game.defender.position = tile(46, 36);
  // brings the healer into the defender's view
  game.tick();
  healer.previousPosition = tile(44, 40);
  healer.position = tile(43, 40);
  healer.destination = tile(30, 30);
  healer.facing = 270;
  change(healer, game.ticks);
  const me = { slot: 1, role: "defender", name: "Defender", player: game.defender } as const;
  const view = new GameView(game, [me], game.defender);
  view.observe();
  return view.healers[0]!.nextPosition;
}

describe("a healer's next step, as a player expects it", () => {
  it("goes on the same way as the last one, wherever the healer is heading", () => {
    expect(seenHealer(() => {})).toEqual(tile(42, 40));
  });

  it("goes toward the player the healer faces, even if it only wanders", () => {
    expect(seenHealer((healer) => (healer.facing = 143))).toEqual(tile(44, 39));
  });

  it("stays put for a healer that stood still or just sprayed", () => {
    expect(seenHealer((healer) => (healer.previousPosition = healer.position))).toEqual(tile(43, 40));
    const sprays = (healer: Healer, tick: number) => {
      healer.lastSprayed = "player";
      healer.sprayedOn = tick;
    };
    expect(seenHealer(sprays)).toEqual(tile(43, 40));
  });
});
