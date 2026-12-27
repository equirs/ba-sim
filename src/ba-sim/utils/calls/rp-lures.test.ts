import { describe, expect, it } from "vitest";
import type { HealerView, PlayerApi } from "../../core/api";
import { tile } from "../../core/tile";
import { fightOrBringRps } from "./rp-lures";

const AT = tile(20, 40);

// a player with a healer beside them that follows them and lives on
function followed(time: number): PlayerApi {
  const healer = {
    id: 1,
    dying: false,
    position: tile(21, 40),
    target: { kind: "player", position: AT },
    hitpoints: 60,
    estimatedHitpoints: 60,
    poisonDamage: 0,
    nextPoisonHitTick: 0,
    eggHits: [],
  } as unknown as HealerView;
  return {
    time,
    me: { position: AT },
    game: { healers: [healer], healer: () => healer, tick: 90, messages: [], chat: [] },
    note: () => {},
    heardChat: () => false,
  } as unknown as PlayerApi;
}

describe("fightOrBringRps", () => {
  it("leaves a healer that follows the player past the hold's end to the fight", () => {
    let fights = 0;
    const fight = function* () {
      fights++;
      yield [];
    };
    const steps = fightOrBringRps(followed(54.0), { from: 30.0, byTick: 140, until: 54.0 }, fight);
    expect(steps.next().done).toBe(false);
    expect(steps.next()).toEqual({ done: true, value: false });
    expect(fights).toBe(1);
  });
});
