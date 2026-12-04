import { describe, expect, it } from "vitest";
import { InputQueue } from "../sim/controller";
import { drawnNpcs, npcMenuOrder, npcStack } from "./npc-stacks";
import { testGame } from "../sim/test-game";
import { tile, type Tile } from "../sim/tile";

const TILE = tile(10, 10);

function npc(name: string, position: Tile = TILE, previousPosition: Tile = position) {
  return { name, position, previousPosition };
}
const names = (npcs: readonly { readonly name: string }[]) => npcs.map(({ name }) => name).join("");

describe("NPC stacks", () => {
  const [a, b, c, d] = [npc("1"), npc("2"), npc("3"), npc("4")];
  const moving = ["1", "2", "3", "4"].map((name) => npc(name, TILE, tile(9, 10)));

  it("draws only the first of a still stack", () => {
    expect(names(drawnNpcs([a, b, c, d]))).toBe("1");
  });

  it("lists a still stack as 1, 4, 3, 2", () => {
    expect(names(npcMenuOrder([a, b, c, d]))).toBe("1432");
  });

  it("draws all of a moving stack, listing the last drawn first", () => {
    expect(names(drawnNpcs(moving))).toBe("1234");
    expect(names(npcMenuOrder(moving))).toBe("4321");
  });

  it("keeps a still stack's order while an NPC moves elsewhere", () => {
    const walker = npc("5", tile(20, 20), tile(19, 20));
    expect(names(npcMenuOrder([a, b, c, walker]).filter((n) => n !== walker))).toBe("132");
  });

  it("stacks tiles apart", () => {
    const elsewhere = npc("5", tile(20, 20));
    expect(names(drawnNpcs([a, b, elsewhere]))).toBe("15");
  });

  it("draws a moving NPC passing over a still one", () => {
    const passing = npc("5", TILE, tile(9, 10));
    expect(names(drawnNpcs([passing, a]))).toBe("51");
    expect(names(npcStack([passing, a], a))).toBe("1");
  });
});

describe("a healer spawning on a still healer", () => {
  it("joins the end of the player's list, so it starts hidden under the older one", () => {
    const { game } = testGame();
    const player = game.defender;
    player.position = game.layout.healerSpawn;
    game.healers.spawnIfRoom(game);
    game.tick();
    game.healers.spawnIfRoom(game);
    game.tick();
    const [older, newer] = game.healers.list;
    expect(game.npcOrder(player).filter((known) => game.healers.list.some((healer) => healer === known))).toEqual([
      older,
      newer,
    ]);
    const still = (name: string) => npc(name, game.layout.healerSpawn);
    expect(names(npcMenuOrder([still("1"), still("2")]))).toBe("12");
    expect(names(drawnNpcs([still("1"), still("2")]))).toBe("1");
  });

  it("keeps a list for each player, since each client knows the NPCs in its own view", () => {
    const { game } = testGame();
    const far = game.addPlayer(
      tile(game.layout.healerSpawn.x, game.layout.healerSpawn.y - 30),
      "collector",
      new InputQueue(),
    );
    game.defender.position = game.layout.healerSpawn;
    game.healers.spawnIfRoom(game);
    game.tick();
    expect(game.npcOrder(game.defender)).toEqual(game.healers.list);
    expect(game.npcOrder(far)).toEqual([]);
  });
});
