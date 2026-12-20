import type { CombatNpcView, PlayerApi } from "../../core/api";
import { chebyshev } from "../../core/tile";
import { FIGHTER_SPAWN, RANGER_SPAWN } from "../../tiles";
import { carriesArrows, type FightPlan } from "./fighting";

// the 3rd age bow's range
const BOW_RANGE = 9;
// the ticks a tagged npc gets to take the player as its target before another tag
const TAG_RETRY = 4;

/**
 * Returns whether the npc roams east of its spawn with no target. From there it can see the players on the east side
 * and chase one out of the attackers' view, so a bow tag pulls it back.
 */
export function roamingEast({ kind, target, moving, dying, position }: CombatNpcView): boolean {
  const spawn = kind === "fighter" ? FIGHTER_SPAWN : RANGER_SPAWN;
  return target === null && moving && !dying && position.x > spawn.x;
}

/** Returns a key for the npc, which stays the same across ticks while its view doesn't. */
export function npcKey({ kind, id }: CombatNpcView): string {
  return `${kind} ${id}`;
}

// An npc the plan tags within reach: a fresh one no player has hit and this fight hasn't tagged, or one no attacker is the
// target of that this fight hasn't tagged lately and that wanders by the plan or roams east. Fresh ones go first, since
// the plan names them (e.g. W10's 6s fighter before a wandering 6s ranger), then the nearest.
export function freshToTag(
  a: PlayerApi,
  plan: FightPlan,
  tagged: ReadonlyMap<string, number>,
  fought: CombatNpcView | undefined,
): CombatNpcView | undefined {
  const { tagWandering, skip, first, chase = true } = plan;
  const tagFresh = plan.tagFresh ?? preferredFresh(a, plan);
  const fresh = (npc: CombatNpcView) => tagFresh(npc) && npc.hitsplats.length === 0 && !tagged.has(npcKey(npc));
  const onAttacker = ({ target }: CombatNpcView) => target !== null && a.game.player(target).role === "attacker";
  const wandering = (npc: CombatNpcView) =>
    ((tagWandering?.(npc) ?? false) || (roamingEast(npc) && carriesArrows(a))) &&
    !onAttacker(npc) &&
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

// Fresh npcs of the plan's preferred kind, which a tag takes off random teammates before their first pick (user). A
// player without arrows can't tag.
function preferredFresh(a: PlayerApi, { prefer }: FightPlan): (npc: CombatNpcView) => boolean {
  return (npc) => npc.kind === prefer && carriesArrows(a);
}
