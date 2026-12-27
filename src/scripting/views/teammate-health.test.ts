import { describe, expect, it } from "vitest";
import { InputQueue } from "../../sim/controller";
import type { Role } from "../../sim/game";
import { testGame } from "../../sim/test-game";
import { tile } from "../../sim/tile";
import type { TeamMember } from "./game-view";
import { TeammateHealth } from "./teammate-health";

function team(viewerRole: Role) {
  const { game } = testGame({ spawnHealers: false, spawnRunners: false });
  const viewer = game.addPlayer(tile(30, 30), viewerRole, new InputQueue());
  const defender = game.addPlayer(tile(31, 30), "defender", new InputQueue());
  const members: TeamMember[] = [
    { slot: 1, role: viewerRole, name: "Viewer", player: viewer },
    { slot: 2, role: "defender", name: "Defender", player: defender },
  ];
  defender.health.hitpoints = 50;
  return { viewer, defender, members };
}

describe("teammate health", () => {
  it("gives a healer every teammate's exact hitpoints", () => {
    const { viewer, defender, members } = team("healer");
    expect(new TeammateHealth(viewer, members).hitpoints(defender)).toBe(50);
  });

  it("gives other roles full health until they see a health bar", () => {
    const { viewer, defender, members } = team("attacker");
    const health = new TeammateHealth(viewer, members);
    expect(health.hitpoints(defender)).toBe(99);
    defender.health.hits.push({ amount: 2, tick: 5, hitpoints: 50, style: "damage", by: null });
    health.observe([defender], 6);
    expect(Math.abs(health.hitpoints(defender) - 50)).toBeLessThanOrEqual(2);
  });

  it("keeps the last reading once the bar is gone", () => {
    const { viewer, defender, members } = team("collector");
    const health = new TeammateHealth(viewer, members);
    defender.health.hits.push({ amount: 2, tick: 5, hitpoints: 50, style: "damage", by: null });
    health.observe([defender], 6);
    const read = health.hitpoints(defender);
    defender.health.hitpoints = 20;
    health.observe([defender], 30);
    expect(health.hitpoints(defender)).toBe(read);
  });

  it("knows a teammate is poisoned only from a poison splat seen in the last poison interval", () => {
    const { viewer, defender, members } = team("healer");
    const health = new TeammateHealth(viewer, members);
    defender.health.hits.push({ amount: 2, tick: 40, hitpoints: 48, style: "poison", by: null });
    expect(health.poisoned(defender, 40)).toBe(false);
    health.observe([defender], 40);
    expect(health.poisoned(defender, 70)).toBe(true);
    expect(health.poisoned(defender, 71)).toBe(false);
  });
});
