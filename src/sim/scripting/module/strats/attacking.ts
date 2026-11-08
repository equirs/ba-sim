import type { CombatKind, CombatNpcView, PlayerApi, ScriptSteps, Tile } from "../core/api";
import { sameTile } from "../core/tile";

// the ticks a click takes to land, plus the wait that leaves a 3 tick gap between attacks
const WAIT_AFTER_CLICK = 2;
const ATTACK_RANGE = 9;

/** How a player attacks fighters and rangers. */
export interface AttackPlan {
  /** Stops attacking once this holds. */
  readonly done?: () => boolean;
  /** Walks to one out of range, which leaves the player's tile. */
  readonly chase?: boolean;
  /** Shoots this kind first, when one is in range. */
  readonly prefer?: CombatKind;
  /** Walks to this tile while nothing is in range, so the player attacks on the way there. */
  readonly home?: Tile;
}

function distanceTo(a: PlayerApi, { position }: CombatNpcView): number {
  const { x, y } = a.me.position;
  return Math.max(Math.abs(position.x - x), Math.abs(position.y - y));
}

function nextTarget(a: PlayerApi, { chase = false, prefer }: AttackPlan): CombatNpcView | undefined {
  const living = a.game.combatNpcs.filter(({ dying }) => !dying);
  const reachable = chase ? living : living.filter((npc) => distanceTo(a, npc) <= ATTACK_RANGE);
  const score = (npc: CombatNpcView) => (npc.kind === prefer ? 0 : 1) * ATTACK_RANGE * 2 + distanceTo(a, npc);
  return reachable.sort((p, q) => score(p) - score(q))[0];
}

/** Takes arrows from the attacker item machine, and waits until they are in the inventory. */
export function* takeArrows(a: PlayerApi): ScriptSteps {
  yield* a.send(a.clicks.takeArrows());
  yield* a.waitUntil(() => a.me.inventory.includes("bullet-arrow"), Infinity);
}

/** Shoots fighters and rangers as often as attacks allow, by the plan. */
export function* attackCombatNpcs(a: PlayerApi, plan: AttackPlan = {}): ScriptSteps {
  while (plan.done?.() !== true) {
    const npc = nextTarget(a, plan);
    if (npc === undefined) {
      const { home } = plan;
      const walkHome = home !== undefined && a.me.idle && !sameTile(a.me.position, home);
      yield* walkHome ? a.send(a.clicks.walk(home)) : a.wait();
    } else {
      yield* a.send(a.clicks.attack(npc));
      const ready = a.game.tick + WAIT_AFTER_CLICK;
      yield* a.waitUntil(() => a.game.tick >= ready || plan.done?.() === true, Infinity);
    }
  }
}
