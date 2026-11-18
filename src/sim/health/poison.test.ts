import { describe, expect, it } from "vitest";
import { HEALER_POISON, PlayerPoison } from "./poison";

function hitsFrom(poison: PlayerPoison, ticks: number): [number, number][] {
  const hits: [number, number][] = [];
  for (let tick = 0; tick <= ticks; tick++) {
    const damage = poison.hitOn(tick);
    if (damage !== null) {
      hits.push([tick, damage]);
    }
  }
  return hits;
}

describe("player poison", () => {
  it("hits 2 five times, then 1 five times, every 30 ticks from 31 after the spray", () => {
    const poison = new PlayerPoison();
    poison.poison(HEALER_POISON, 10);
    const hits = hitsFrom(poison, 400);
    expect(hits.map(([, damage]) => damage)).toEqual([2, 2, 2, 2, 2, 1, 1, 1, 1, 1]);
    expect(hits.map(([tick]) => tick)).toEqual([41, 71, 101, 131, 161, 191, 221, 251, 281, 311]);
    expect(poison.active).toBe(false);
  });

  it("restores the severity on a second spray but keeps the hit timer", () => {
    const poison = new PlayerPoison();
    poison.poison(HEALER_POISON, 0);
    expect(poison.hitOn(31)).toBe(2);
    poison.poison(HEALER_POISON, 40);
    const hits = hitsFrom(poison, 400).filter(([tick]) => tick > 31);
    expect(hits[0]).toEqual([61, 2]);
    expect(hits.filter(([, damage]) => damage === 2)).toHaveLength(5);
  });
});
