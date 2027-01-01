import { afterEach, describe, expect, it, vi } from "vitest";
import { preset } from "../../../strategies/catalog";
import { AttackHits } from "../../../sim/combat/attack-hits";
import { playFixed } from "../../../scripting/run/play-fixed";
import { waveTick } from "../../core/time";

// the first hit on the W7 Reg fighter of the spawn, with the attackers' calls
function firstHit(spawnTime: number, calls: string) {
  const add = vi.spyOn(AttackHits.prototype, "add");
  playFixed(preset("Reg", 7), { calls: { a: calls }, until: spawnTime + 3.0 });
  const hits = add.mock.calls.map(([hit]) => hit);
  return hits.find(({ npc }) => npc.kind === "fighter" && npc.spawnedOn === waveTick(spawnTime));
}

describe("SpecLures", () => {
  afterEach(() => vi.restoreAllMocks());

  // the first guess after accurate is aggressive
  it.each([
    { calls: "acc agg", correct: true },
    { calls: "acc def", correct: false },
  ])("guesses the arrows for a fighter that spawns as the call changes on $calls", ({ calls, correct }) => {
    expect(firstHit(30.0, calls)).toMatchObject({ attackedOn: waveTick(30.6), correct });
  });

  it("tags with the called arrows when the call holds", () => {
    expect(firstHit(36.0, "acc def")).toMatchObject({ attackedOn: waveTick(36.6), correct: true });
  });
});
