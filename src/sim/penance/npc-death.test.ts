import { describe, expect, it } from "vitest";
import { DEALT_POISON, POISON, type Hit, type HitCause } from "./hits";
import { deathTick } from "./npc-death";

const hit = (tick: number, amount: number, cause: HitCause): Hit => ({ amount, tick, hitpoints: 0, ...cause });
const noneDue = () => false;

describe("deathTick", () => {
  it("takes a kill in the npc's own turn at once", () => {
    expect(deathTick([hit(20, 3, POISON)], noneDue)).toBe(20);
  });

  it("takes a player's kill a tick later", () => {
    expect(deathTick([hit(20, 3, DEALT_POISON)], noneDue)).toBe(21);
  });

  it("takes an overkill at once", () => {
    expect(deathTick([hit(20, 3, DEALT_POISON), hit(20, 0, DEALT_POISON)], noneDue)).toBe(20);
  });

  it("ignores a 0 from an earlier tick", () => {
    expect(deathTick([hit(19, 0, DEALT_POISON), hit(20, 3, DEALT_POISON)], noneDue)).toBe(21);
  });

  it("takes a player's kill at once when a hit is due the next tick", () => {
    expect(deathTick([hit(20, 3, DEALT_POISON)], (tick) => tick === 21)).toBe(20);
  });

  it("returns null without a hit", () => {
    expect(deathTick([], noneDue)).toBeNull();
  });
});
