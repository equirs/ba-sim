import type { CombatNpcView, AttackerApi } from "../../core/api";
import { chebyshev } from "../../core/tile";
import { FIGHTER_SPAWN, RANGER_SPAWN } from "../../tiles";
import { BOW_RANGE, carriesArrows, type FightPlan } from "./fighting";
import { likelyTarget } from "../penance/target-guesses";
import { luredOntoRole } from "../penance/healer-targets";

// the ticks a tagged npc gets to take the player as its target before another tag
const TAG_RETRY = 4;

/**
 * Returns whether the npc roams east of its spawn with no target. From there it can see the players on the east side
 * and chase one out of the attackers' view, so a bow tag pulls it back.
 */
export function roamingEast(a: AttackerApi, npc: CombatNpcView): boolean {
  const { kind, moving, dying, position } = npc;
  const spawn = kind === "fighter" ? FIGHTER_SPAWN : RANGER_SPAWN;
  return moving && !dying && position.x > spawn.x && likelyTarget(a, npc) === null;
}

/** Returns a key for the npc, which stays the same across ticks while its view doesn't. */
export function npcKey({ kind, id }: CombatNpcView): string {
  return `${kind} ${id}`;
}

// An npc the plan tags within reach: a fresh one nobody has hit or tagged, or one that wanders without targeting an
// attacker and wasn't tagged lately. A roaming one of the other kind gets one tag, then it's the other attacker's. Fresh ones go first, since the plan names them (e.g. W10's 6s fighter before a
// wandering 6s ranger), then the nearest.
export function freshToTag(
  a: AttackerApi,
  plan: FightPlan,
  tagged: ReadonlyMap<string, number>,
  fought: CombatNpcView | undefined,
): CombatNpcView | undefined {
  const { tagWandering, skip, first, chase = true } = plan;
  const tagFresh = plan.tagFresh ?? preferredFresh(a, plan);
  const fresh = (npc: CombatNpcView) => tagFresh(npc) && npc.hitsplats.length === 0 && !tagged.has(npcKey(npc));
  const ownKind = ({ kind }: CombatNpcView) => plan.prefer === undefined || kind === plan.prefer;
  const roaming = (npc: CombatNpcView) =>
    roamingEast(a, npc) && carriesArrows(a) && (ownKind(npc) || !tagged.has(npcKey(npc)));
  const wandering = (npc: CombatNpcView) =>
    ((tagWandering?.(npc) ?? false) || roaming(npc)) &&
    !luredOntoRole(a, npc, "attacker") &&
    a.tick - (tagged.get(npcKey(npc)) ?? -TAG_RETRY) >= TAG_RETRY;
  const up = a.game.combatNpcs.filter((npc) => !npc.dying && !(skip?.(npc) ?? false));
  const firstUp = first !== undefined && up.some(first);
  return up
    .filter((npc) => fought === undefined || npcKey(npc) !== npcKey(fought))
    .filter((npc) => !firstUp || first(npc))
    .filter((npc) => fresh(npc) || wandering(npc))
    .filter((npc) => chase || chebyshev(a.me.position, npc.position) <= BOW_RANGE)
    .sort(
      (p, q) =>
        Number(fresh(q)) - Number(fresh(p)) ||
        chebyshev(a.me.position, p.position) - chebyshev(a.me.position, q.position),
    )[0];
}

// Fresh npcs of the plan's preferred kind, which a tag takes off random teammates before their first pick. A player
// without arrows can't tag.
function preferredFresh(a: AttackerApi, { prefer }: FightPlan): (npc: CombatNpcView) => boolean {
  return (npc) => npc.kind === prefer && carriesArrows(a);
}
