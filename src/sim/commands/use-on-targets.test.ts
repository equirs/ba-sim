import { describe, expect, it } from "vitest";
import type { Game } from "../game";
import { NOTHING_INTERESTING } from "./interactions";
import { testGame } from "../test-game";
import { chebyshev } from "../tile";

// leaves out the wave header
const messages = (game: Game) => game.messages.slice(1).map(({ text }) => text);

describe("using an item on a target that otherwise only takes clicks", () => {
  it("walks beside an egg hopper, then answers", () => {
    const { game, input } = testGame();
    const player = game.defender;
    player.inventory.add("vial");
    const hopper = game.layout.eggHoppers[0]!;
    input.push({ type: "interact", target: { kind: "use", item: "vial", on: { kind: "egg-hopper", tile: hopper } } });
    game.tick();
    for (let tick = 0; tick < 60 && player.interaction !== null; tick++) {
      game.tick();
    }
    expect(chebyshev(player.position, hopper)).toBe(1);
    expect(messages(game)).toEqual([NOTHING_INTERESTING]);
  });

  it("follows a fighter to use the item on it", () => {
    const { game, input } = testGame({ spawnCombatNpcs: true, spawnHealers: false, spawnRunners: false });
    const player = game.defender;
    player.inventory.add("vial");
    while (game.combat.fighter.list.length === 0) {
      game.tick();
    }
    const fighter = game.combat.fighter.list[0]!;
    input.push({ type: "interact", target: { kind: "use", item: "vial", on: { kind: "fighter", id: fighter.id } } });
    game.tick();
    for (let tick = 0; tick < 60 && player.interaction !== null; tick++) {
      game.tick();
    }
    expect(chebyshev(player.position, fighter.position)).toBeLessThanOrEqual(1);
    expect(messages(game)).toEqual([NOTHING_INTERESTING]);
  });
});
