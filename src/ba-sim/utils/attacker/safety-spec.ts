import type { CombatNpcView, AttackerApi } from "../../core/api";
import { livingCombatNpc } from "../penance/combat-npcs";
import { npcKey } from "./combat-tags";

/** The most damage a first hit can do and still count as very low: a missed roll's 5 from the level bonus, or up to 2 more. */
export const LOW_FIRST_HIT = 7;

/**
 * A claw spec on a 6s spawn the player's first hit on was very low, so it dies in time for the 18s spawn. The spec
 * costs the energy for the first of the player's two later specs, which the plan then skips (`used`).
 *
 * @category Specs
 */
export class SafetySpec {
  readonly #a: AttackerApi;
  readonly #covers: (npc: CombatNpcView) => boolean;
  #chosen: string | null = null;
  #energyBefore = 0;

  constructor(a: AttackerApi, covers: (npc: CombatNpcView) => boolean) {
    this.#a = a;
    this.#covers = covers;
  }

  /** Returns whether the player claw specs the npc for safety: the first covered npc their first hit on is very low. */
  wants(npc: CombatNpcView): boolean {
    if (this.#chosen !== null) {
      return this.#chosen === npcKey(npc) && !this.used;
    }
    const live = livingCombatNpc(this.#a, npc.kind, npc.id);
    const hit = live === undefined || !this.#covers(live) ? null : ownFirstHit(this.#a, live);
    if (hit === null || hit > LOW_FIRST_HIT) {
      return false;
    }
    this.#chosen = npcKey(npc);
    this.#energyBefore = this.#a.me.specEnergy;
    return true;
  }

  /** Whether the safety spec went out. */
  get used(): boolean {
    return this.#chosen !== null && this.#a.me.specEnergy < this.#energyBefore;
  }
}

/**
 * Returns the damage of the player's first attack on the npc, from its XP drop, or its splat for a 0, which gives no XP.
 * Returns null before any.
 *
 * @category Specs
 */
export function ownFirstHit(a: AttackerApi, npc: CombatNpcView): number | null {
  const drops = a.me.xpDrops
    .filter(({ target }) => target?.kind === npc.kind && target.id === npc.id)
    .map(({ tick, damage }) => ({ tick, damage }));
  const zeros = npc.hitsplats
    .filter(({ by, damage }) => by === a.me.slot && damage === 0)
    .map(({ attackedOn, damage }) => ({ tick: attackedOn, damage }));
  return [...drops, ...zeros].sort((p, q) => p.tick - q.tick)[0]?.damage ?? null;
}
