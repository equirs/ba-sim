import { afterEach, describe, expect, it, vi } from "vitest";
import { preset } from "../../../strategies/catalog";
import { AttackHits } from "../../../sim/combat/attack-hits";
import { presetWave } from "../../../scripting/preset";
import { play } from "../../../scripting/run/sweep";
import { waveTick } from "../../core/time";

const SEEDS = Array.from({ length: 12 }, (_, i) => i + 1);

// whether the first hit on each seed's fighter of the spawn answered the call, for those tagged as it spawned
function tagsOn(spawnTime: number): boolean[] {
  const spawn = waveTick(spawnTime);
  const options = { ...presetWave(preset("Reg", 7)), depth: 1, attackersPotted: true, maxTicks: spawn + 5 };
  return SEEDS.flatMap((seed) => {
    const add = vi.spyOn(AttackHits.prototype, "add").mockClear();
    play({ ...options, seed }, []);
    const hits = add.mock.calls.map(([hit]) => hit);
    const tag = hits.find(({ npc }) => npc.kind === "fighter" && npc.spawnedOn === spawn);
    return tag !== undefined && tag.attackedOn <= spawn + 2 ? [tag.correct] : [];
  });
}

describe("SpecLures", () => {
  afterEach(() => vi.restoreAllMocks());

  it("guesses the arrows for a fighter that spawns as the call changes", () => {
    const tags = tagsOn(30.0);
    expect(tags).toContain(false);
    expect(tags).toContain(true);
  });

  it("tags with the called arrows when the call holds", () => {
    const tags = tagsOn(36.0);
    expect(tags.length).toBeGreaterThan(0);
    expect(tags).not.toContain(false);
  });
});
