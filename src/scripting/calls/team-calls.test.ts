import { describe, expect, it } from "vitest";
import type { Game } from "../../sim/game";
import type { Player } from "../../sim/player/player";
import { tile, type Tile } from "../../sim/tile";
import type { TeamMember } from "../views/game-view";
import { TeamCalls } from "./team-calls";
import { TeamPlans } from "../run/team-plans";

const NEAR_SPAWN = tile(42, 36);
const game = {
  layout: { healerSpawn: tile(42, 45) },
  messages: [],
  participants: [],
  runners: { list: [] },
  combat: { fighter: { list: [] }, ranger: { list: [] } },
} as unknown as Game;

const player = (position: Tile) => ({ position }) as Player;

const QUIET = { typed: [], chasers: () => [], sureSpawn: () => null };

// a defender's calls for the reserve missed at 42.0, with the healer player on each tile in turn
function callsWith(defenderAt: Tile, ...healerAt: Tile[]): string[] {
  const calls = new TeamCalls(new TeamPlans());
  const defender = player(defenderAt);
  return healerAt.flatMap((position) => {
    const team = [
      { player: defender, role: "defender" },
      { player: player(position), role: "healer" },
    ] as TeamMember[];
    return calls.due(game, { player: defender, role: "defender", missedReserves: [42], ...QUIET }, team);
  });
}

describe("a missed reserve", () => {
  it("is called once when the healer player is too far from the spawn to see it", () => {
    expect(callsWith(NEAR_SPAWN, tile(40, 25), tile(40, 25))).toEqual(["no 42"]);
  });

  it("is called when the healer player is out of the caller's view", () => {
    expect(callsWith(tile(30, 45), tile(50, 45))).toEqual(["no 42"]);
  });

  it("isn't called for a healer player who saw it, even once they leave", () => {
    expect(callsWith(NEAR_SPAWN, tile(43, 38), tile(40, 22))).toEqual([]);
  });
});

describe("a missed reserve the healer player saw", () => {
  const healer = player(tile(43, 38));
  const [sure, unsure] = [() => 80, () => null];

  // the healer player's calls with the main on the tile, after the messages they typed
  function healerCalls(mainAt: Tile, sureSpawn: () => number | null, ...typed: string[]): string[] {
    const main = player(mainAt);
    const withMain = { ...game, participants: [{ player: main, scroller: true }] } as unknown as Game;
    const caller = {
      player: healer,
      role: "healer",
      missedReserves: [42],
      typed,
      chasers: () => [],
      sureSpawn,
    } as const;
    return new TeamCalls(new TeamPlans()).due(withMain, caller, []);
  }

  it("gets a call of the late spawn for a main who can't see it", () => {
    expect(healerCalls(tile(16, 44), sure)).toEqual(["48sp"]);
  });

  it("gets a no call when the healer player isn't sure of the late spawn", () => {
    expect(healerCalls(tile(16, 44), unsure)).toEqual(["no 42"]);
  });

  it("gets no call when the main sees the spawn or a later spawn is already called", () => {
    expect(healerCalls(tile(40, 38), sure)).toEqual([]);
    expect(healerCalls(tile(16, 44), sure, "60sp")).toEqual([]);
  });
});
