import { describe, expect, it } from "vitest";
import { PlayerHealth } from "./player-health";

describe("player health", () => {
  it("lands a hit on its tick and caps the splat at the hitpoints left", () => {
    const health = new PlayerHealth(100);
    health.hitpoints = 3;
    health.queue({ amount: 5, landsOn: 2, style: "damage" });
    expect(health.land(1)).toEqual([]);
    expect(health.land(2)).toHaveLength(1);
    expect(health.hits).toEqual([{ amount: 3, tick: 2, hitpoints: 0, style: "damage", by: null }]);
    expect(health.diedOn).toBe(2);
  });

  it("stays in combat for the ticks given after a combat hit, until a penance death, but not after other splats", () => {
    const health = new PlayerHealth(100);
    health.queue({ amount: 0, landsOn: 1, style: "damage", combat: true });
    health.queue({ amount: 5, landsOn: 20, style: "damage" });
    for (let tick = 1; tick <= 20; tick++) {
      health.land(tick);
    }
    expect([1, 8, 9].map((tick) => health.inCombat(tick, 8))).toEqual([true, true, false]);
    expect(health.inCombat(20, 8)).toBe(false);
    health.queue({ amount: 0, landsOn: 21, style: "damage", combat: true });
    health.land(21);
    health.leaveCombat();
    expect(health.inCombat(22, 8)).toBe(false);
  });

  it("splats a miss as 0", () => {
    const health = new PlayerHealth(100);
    health.queue({ amount: 0, landsOn: 1, style: "damage" });
    expect(health.land(1)).toHaveLength(1);
    expect(health.hitpoints).toBe(99);
  });

  it("regenerates 1 every 100 ticks from its timer, up to the max", () => {
    const health = new PlayerHealth(30);
    health.hitpoints = 97;
    for (let tick = 1; tick <= 330; tick++) {
      health.land(tick);
    }
    expect(health.hitpoints).toBe(99);
    health.hitpoints = 90;
    for (let tick = 331; tick <= 429; tick++) {
      health.land(tick);
    }
    expect(health.hitpoints).toBe(90);
    health.land(430);
    expect(health.hitpoints).toBe(91);
  });
});
