import { describe, expect, it } from "vitest";
import type { Game } from "../../sim/game";
import type { Player } from "../../sim/player/player";
import { tile } from "../../sim/tile";
import { KnownCombatGroup } from "./known-counts";

const COUNTS = { cap: 2, total: 3, hitpoints: 10, defence: 1 };
const viewer = { position: tile(20, 40) } as Player;

function stubGame() {
  return { ticks: 0, schedule: { lastSpawnCheck: null as number | null }, messages: [] as Game["messages"] };
}

function npc(id: number, deadOn: number | null = null) {
  return { id, sighting: id, deadOn, dying: deadOn !== null, position: tile(22, 42) };
}

function at(game: ReturnType<typeof stubGame>, tick: number, check: boolean): Game {
  game.ticks = tick;
  if (check) {
    game.schedule.lastSpawnCheck = tick;
  }
  return game as unknown as Game;
}

describe("known combat counts", () => {
  it("spawns one at each check while under the cap", () => {
    const known = new KnownCombatGroup(COUNTS, "Fighters");
    const game = stubGame();
    known.observe([], at(game, 10, true), viewer);
    known.observe([], at(game, 20, true), viewer);
    known.observe([], at(game, 30, true), viewer);
    expect(known.toSpawn).toBe(1);
    known.observe([npc(1, 38)], at(game, 35, false), viewer);
    known.observe([], at(game, 40, true), viewer);
    expect(known.toSpawn).toBe(0);
  });

  it("fills in a spawn it missed from a sighting", () => {
    const known = new KnownCombatGroup(COUNTS, "Fighters");
    known.observe([npc(3)], at(stubGame(), 10, false), viewer);
    expect(known.toSpawn).toBe(0);
  });

  it("counts seen deaths from their dead tick until the kill message", () => {
    const known = new KnownCombatGroup(COUNTS, "Fighters");
    const game = stubGame();
    known.observe([npc(1, 15)], at(game, 12, false), viewer);
    expect(known.left(14)).toBe(3);
    expect(known.left(15)).toBe(2);
    game.messages.push({ tick: 16, text: "All of the Penance @mes_hl_red@Fighters</col> have been killed!", to: null });
    known.observe([], at(game, 16, false), viewer);
    expect(known.left(16)).toBe(0);
    expect(known.toSpawn).toBe(0);
  });
});
