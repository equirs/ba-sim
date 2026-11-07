import type { CombatNpcView, PlayerApi, ScriptSteps } from "../core/api";

// the ticks a click takes to land, plus the wait that leaves a 3 tick gap between attacks
const WAIT_AFTER_CLICK = 2;

const ATTACK_RANGE = 9;

function distanceTo(a: PlayerApi, { position }: CombatNpcView): number {
  const { x, y } = a.me.position;
  return Math.max(Math.abs(position.x - x), Math.abs(position.y - y));
}

function nearest(a: PlayerApi): CombatNpcView | undefined {
  const living = a.game.combatNpcs.filter(({ dying }) => !dying);
  return living.sort((p, q) => distanceTo(a, p) - distanceTo(a, q))[0];
}

/** Takes arrows from the attacker item machine, and waits until they are in the inventory. */
export function* takeArrows(a: PlayerApi): ScriptSteps {
  yield* a.send(a.clicks.takeArrows());
  yield* a.waitUntil(() => a.me.inventory.includes("bullet-arrow"), Infinity);
}

/**
 * Shoots the nearest fighter or ranger in range, as often as attacks allow, until the condition holds. With `chase`, it also
 * walks to one out of range, which leaves the player's tile.
 */
export function* attackCombatNpcs(a: PlayerApi, done: () => boolean = () => false, chase = false): ScriptSteps {
  while (!done()) {
    const npc = nearest(a);
    if (npc === undefined || (!chase && distanceTo(a, npc) > ATTACK_RANGE)) {
      yield* a.wait();
    } else {
      yield* a.send(a.clicks.attack(npc));
      yield* a.wait(WAIT_AFTER_CLICK);
    }
  }
}
