import { describe, expect, it } from "vitest";
import { InputQueue } from "../controller";
import type { Role } from "../game";
import { EGG_ITEMS } from "../items/items";
import { testGame } from "../test-game";
import { tile } from "../tile";

const CONVERT = { type: "interact", target: { kind: "converter" } } as const;

function nextToConverter(standing = true, role: Role = "collector") {
  const { game } = testGame();
  const input = new InputQueue();
  const player = game.addPlayer(tile(36, standing ? 15 : 16), role, input);
  for (const egg of EGG_ITEMS) {
    for (let i = 0; i < 5; i++) {
      player.inventory.add(egg);
    }
  }
  game.tick();
  game.cannonRng.nextInt = () => 84;
  return { game, input, player };
}

const counts = (player: ReturnType<typeof nextToConverter>["player"]) =>
  (["red-egg", "green-egg", "blue-egg"] as const).map((egg) => player.inventory.count(egg));

describe("the collector converter", () => {
  it("converts a tick after a click while standing beside it", () => {
    const { game, input, player } = nextToConverter();
    input.push(CONVERT);
    game.tick();
    expect(counts(player)).toEqual([5, 5, 5]);
    game.tick();
    expect(counts(player)).toEqual([5, 10, 0]);
    expect(game.messages.at(-1)!.text).toBe("You convert all of your eggs successfully!");
  });

  it("converts 3 ticks after the player arrives", () => {
    const { game, input, player } = nextToConverter(false);
    input.push(CONVERT);
    game.tick();
    expect(player.position).toEqual(tile(36, 15));
    game.tick();
    game.tick();
    expect(counts(player)).toEqual([5, 5, 5]);
    game.tick();
    expect(counts(player)).toEqual([5, 10, 0]);
  });

  it("loses eggs to a failed roll, and says so", () => {
    const { game, input, player } = nextToConverter();
    game.cannonRng.nextInt = () => 85;
    input.push(CONVERT);
    game.tick();
    game.tick();
    expect(counts(player)).toEqual([0, 0, 0]);
    expect(game.messages.at(-1)!.text).toBe("Not all eggs survived the process...");
  });

  it("says so at once with no eggs", () => {
    const { game, input, player } = nextToConverter();
    (["red-egg", "green-egg", "blue-egg"] as const).forEach((egg) => {
      while (player.inventory.remove(egg));
    });
    input.push(CONVERT);
    game.tick();
    expect(player.activity).toBeNull();
    expect(game.messages.at(-1)!.text).toBe("You don't have any red, green or blue eggs to convert.");
  });

  it("refuses other roles", () => {
    const { game, input, player } = nextToConverter(true, "healer");
    input.push(CONVERT);
    game.tick();
    game.tick();
    expect(counts(player)).toEqual([5, 5, 5]);
    expect(game.messages.at(-1)).toMatchObject({
      text: "You must be the collector to use the Collector Converter.",
      to: player,
    });
  });
});
