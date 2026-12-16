import type { CombatNpcView, PlayerApi, ScriptSteps } from "../../core/api";
import { chebyshev, sameTile } from "../../core/tile";
import { freshToTag, npcKey } from "./combat-tags";
import { attackOnce, BOW_RANGE, fightOne, switchTo, type FightPlan } from "./fighting";
import { bowFor, venatorTarget } from "./venator";

function nextTarget(a: PlayerApi, plan: FightPlan): CombatNpcView | undefined {
  const { prefer, chase = true } = plan;
  const specFirst = (npc: CombatNpcView) => plan.specFirst === true && (plan.spec?.(npc) ?? false);
  const score = (npc: CombatNpcView) =>
    (specFirst(npc) ? 0 : 2000) + (npc.kind === prefer ? 0 : 1000) + chebyshev(a.me.position, npc.position);
  const reachable = (npc: CombatNpcView) =>
    !npc.dying && !(plan.skip?.(npc) ?? false) && (chase || chebyshev(a.me.position, npc.position) <= BOW_RANGE);
  return a.game.combatNpcs.filter(reachable).sort((p, q) => score(p) - score(q))[0];
}

/** Fights fighters and rangers with real attacks, by the plan. */
export function* fightCombatNpcs(a: PlayerApi, plan: FightPlan = {}): ScriptSteps {
  const { done = () => false } = plan;
  const tagged = new Map<string, number>();
  // a spec that doesn't kill leaves the npc to the bow, since the next spec is for a later spawn (user)
  const specced = new Set<string>();
  // the npc being fought needs no tag
  const fresh = (fought?: CombatNpcView) => freshToTag(a, plan, tagged, fought);
  const lureDue = () => plan.lures?.due(a) ?? false;
  while (!done()) {
    const lure = plan.lures?.step(a) ?? null;
    if (lure !== null) {
      yield* lure;
      continue;
    }
    const npc = aimedAt(a, plan, nextTarget(a, plan));
    const toTag = fresh(npc);
    if (toTag !== undefined) {
      tagged.set(npcKey(toTag), a.tick);
      const kite = plan.kiteTo === undefined ? {} : { kiteTo: plan.kiteTo };
      yield* attackOnce(a, toTag, { loadout: () => bowFor(a, toTag), ...kite });
    } else if (npc === undefined) {
      yield* standBy(a, plan);
    } else {
      const fight = fightFor(a, npc, plan);
      const energy = a.me.specEnergy;
      const spec = fight.spec === true && !specced.has(npcKey(npc));
      yield* fightOne(a, npc, { ...fight, spec, done: () => fight.done!() || fresh(npc) !== undefined || lureDue() });
      if (a.me.specEnergy < energy) {
        specced.add(npcKey(npc));
      }
    }
  }
}

// with nothing up to fight, wears the plan's ready loadout and walks home
function* standBy(a: PlayerApi, { ready, home }: FightPlan): ScriptSteps {
  const walkHome = home !== undefined && a.me.idle && !sameTile(a.me.position, home);
  const clicks = [...(ready === undefined ? [] : switchTo(a, ready())), ...(walkHome ? [a.clicks.walk(home)] : [])];
  yield* clicks.length > 0 ? a.send(...clicks) : a.wait();
}

// a venator shot aims at the npc with the most hitpoints that it bounces to, the plan's other picks at the npc itself
function aimedAt(a: PlayerApi, plan: FightPlan, npc: CombatNpcView | undefined): CombatNpcView | undefined {
  const venator = (each: CombatNpcView) => (plan.loadout?.(each) ?? "bow") === "venator";
  if (npc === undefined || !venator(npc)) {
    return npc;
  }
  return venatorTarget(a, npc, (other) => !(plan.skip?.(other) ?? false) && venator(other));
}

// how the plan fights the npc, until it's done or a preferred kind is up
function fightFor(a: PlayerApi, npc: CombatNpcView, plan: FightPlan): Parameters<typeof fightOne>[2] {
  const { done = () => false, prefer, loadout = () => "bow", spec = () => false, call, kiteTo, chase = true } = plan;
  const next = () => nextTarget(a, plan);
  const specUp = () => plan.specFirst === true && !spec(npc) && next() !== undefined && spec(next()!);
  const preferredUp = () => specUp() || (npc.kind !== prefer && next()?.kind === prefer);
  const outOfRange = () => !chase && chebyshev(a.me.position, npc.position) > BOW_RANGE;
  return {
    loadout: () => loadout(npc),
    spec: spec(npc),
    holdOverCallChange: !(plan.swingThroughCallChange?.(npc) ?? false),
    done: () => done() || preferredUp() || outOfRange(),
    ...(kiteTo === undefined ? {} : { kiteTo }),
    ...(call === undefined ? {} : { call }),
  };
}
