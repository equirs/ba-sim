import { describe, expect, it } from "vitest";
import type { Role } from "../../sim/game";
import type { CombatNpcView, GameView, HealerView, PlayerApi, RunnerView } from "../../ba-sim/core/api";
import { waveTick } from "../../ba-sim/core/time";
import { partnerNeedsCall, type HealerNews } from "./needed-calls";

const CHANGE = waveTick(60.6);
const NEWS: HealerNews = { plannedEnd: 75.0, calledEnd: null, deathsSeen: 0 };

function healer(hitpoints: number, seen: Partial<HealerView> = {}): HealerView {
  const at = { x: 41, y: 33 };
  const poison = { poisonDamage: 4, nextPoisonHit: CHANGE + 2 };
  const view = { id: 1, position: at, dying: false, hitpoints, estimatedHitpoints: hitpoints, foodsEaten: 1 };
  return { ...view, eggHits: [], ...poison, ...seen } as unknown as HealerView;
}

function needs(role: Role, seen: Partial<GameView>, news: HealerNews | null = NEWS, changedOn = CHANGE): boolean {
  const healers = seen.healers ?? [];
  const game = {
    tick: CHANGE,
    healers,
    healersOut: healers.length,
    healersKilled: 0,
    healersToSpawn: 0,
    runners: [] as RunnerView[],
    runnersLeft: 0,
    combatNpcs: [] as CombatNpcView[],
    combatNpcsLeft: 0,
    combatNpcsToSpawn: 0,
    players: () => [],
    ...seen,
  };
  return partnerNeedsCall({ game, chatMessages: [] } as unknown as PlayerApi, role, changedOn, news);
}

describe("a call after a change", () => {
  it("stops for a partner whose penance are all dead, but the wave's first call goes out", () => {
    for (const role of ["attacker", "collector", "healer", "defender"] as const) {
      expect(needs(role, {})).toBe(false);
      expect(needs(role, {}, NEWS, 0)).toBe(true);
    }
  });

  it("goes to the defender while a runner is left", () => {
    expect(needs("healer", { runnersLeft: 1 })).toBe(true);
  });

  it("goes to the attackers unless every fighter and ranger left is dying", () => {
    const dying = { dying: true, deadOn: CHANGE + 2 } as CombatNpcView;
    const early = waveTick(30.6);
    expect(needs("collector", { combatNpcs: [dying], combatNpcsLeft: 1 }, NEWS, early)).toBe(false);
    expect(needs("collector", { combatNpcs: [dying], combatNpcsLeft: 2 }, NEWS, early)).toBe(true);
  });

  it("goes to the attackers late in the wave only for a fighter or ranger in view or to spawn", () => {
    const living = { dying: false, deadOn: null } as CombatNpcView;
    expect(needs("collector", { combatNpcsLeft: 1 })).toBe(false);
    expect(needs("collector", { combatNpcsLeft: 1, combatNpcs: [living] })).toBe(true);
    expect(needs("collector", { combatNpcsLeft: 1, combatNpcsToSpawn: 1 })).toBe(true);
  });

  it("goes to the healer unless poison is about to kill the last healers", () => {
    expect(needs("defender", { healers: [healer(4)] })).toBe(false);
    expect(needs("defender", { healers: [healer(40)] })).toBe(true);
  });

  it("goes to the healer for a healer out of view, until the defender knows it died", () => {
    expect(needs("defender", { healersOut: 1, healersKilled: 1 })).toBe(true);
    expect(needs("defender", { healersOut: 1 }, { ...NEWS, deathsSeen: 1 })).toBe(false);
  });
});

describe("an egg call from 60.0 on", () => {
  const leftover = { healers: [healer(60)] };

  it("waits for the strat's end, then goes out for a healer that lives on", () => {
    expect(needs("attacker", leftover)).toBe(false);
    expect(needs("attacker", { ...leftover, tick: waveTick(75.0) })).toBe(true);
  });

  it("goes out at once without a planned end, or earlier in the wave", () => {
    expect(needs("attacker", leftover, null)).toBe(true);
    expect(needs("attacker", { ...leftover, tick: waveTick(30.6) }, NEWS, waveTick(30.6))).toBe(true);
  });

  it("goes out after the strat's end when the healer called a much later one", () => {
    expect(needs("attacker", { tick: waveTick(75.0) }, { ...NEWS, calledEnd: 96.0 })).toBe(true);
    expect(needs("attacker", { tick: waveTick(75.0) }, { ...NEWS, calledEnd: 78.0 })).toBe(false);
  });
});
