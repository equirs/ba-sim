import type { PlayerApi, ScriptSteps } from "../core/api";

/** Takes arrows from the attacker item machine, and waits until they are in the inventory. */
export function* takeArrows(a: PlayerApi): ScriptSteps {
  yield* a.send(a.clicks.takeArrows());
  yield* a.waitUntil(() => a.me.inventory.includes("bullet-arrow"), Infinity);
}
