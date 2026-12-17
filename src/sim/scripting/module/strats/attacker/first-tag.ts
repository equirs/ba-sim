import type { CombatNpcView, PlayerApi } from "../../core/api";
import { chebyshev } from "../../core/tile";
import { spawnedFrom } from "../penance/combat-npcs";
import type { FightPlan } from "./fighting";

// combat npcs spawn this many seconds apart
const SPAWN_INTERVAL = 6;
// the bows' range plus a couple of steps, within which the fighter is about to be in range
const ABOUT_IN_RANGE = 11;

/**
 * Returns fight plan picks that make the fighter of a spawn the attacker's first tag: a bow tag as soon as it's in
 * range. The same spawn's ranger is left alone while the fighter, not yet hit, is about to come in range, so the shot
 * isn't spent on the ranger first (user, W10's 6s).
 *
 * @example
 * ```ts
 * import { teammateScript } from "ba-sim";
 * import { fightCombatNpcs, fighterTagFirst } from "ba-sim/strats";
 *
 * export default teammateScript({
 *   id: "six-fighter",
 *   name: "6s fighter first",
 *   role: "attacker",
 *   waves: [10],
 *   *run(m) {
 *     yield* fightCombatNpcs(m, { prefer: "fighter", ...fighterTagFirst(m, 6.0) });
 *   },
 * });
 * ```
 */
export function fighterTagFirst(a: PlayerApi, spawn: number): Required<Pick<FightPlan, "tagFresh" | "skip">> {
  const ofSpawn = (npc: CombatNpcView) => spawnedFrom(npc, spawn) && !spawnedFrom(npc, spawn + SPAWN_INTERVAL);
  let fighterHit = false;
  const fighterFresh = () => {
    const fighter = a.game.combatNpcs.find((npc) => npc.kind === "fighter" && ofSpawn(npc));
    fighterHit ||= fighter !== undefined && (fighter.dying || fighter.hitsplats.length > 0);
    return fighter !== undefined && !fighterHit && chebyshev(a.me.position, fighter.position) <= ABOUT_IN_RANGE;
  };
  return {
    tagFresh: (npc) => npc.kind === "fighter" && ofSpawn(npc),
    skip: (npc) => npc.kind === "ranger" && ofSpawn(npc) && fighterFresh(),
  };
}
