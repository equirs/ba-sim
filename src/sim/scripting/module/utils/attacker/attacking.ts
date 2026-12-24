import type { PlayerApi, ScriptSteps, Tile } from "../../core/api";
import { arrowsFor } from "./fighting";
import { heardStyle } from "../calls/heard-calls";

/**
 * Takes arrows from the attacker item machine and starts the run-up once they're in the inventory. Wields the heard
 * style's arrows on the next tick, so the first attack needs no switch. Returns while the player is still walking.
 *
 * @category Single attacks
 */
export function* takeArrows(a: PlayerApi, runTo: Tile): ScriptSteps {
  yield* a.send(a.clicks.takeArrows());
  yield* a.waitUntil(() => a.me.inventory.includes("bullet-arrow"), Infinity);
  yield* a.startWalking(runTo);
  const style = heardStyle(a);
  const wield = style === null ? [] : a.clicks.wield(arrowsFor(style));
  if (wield.length > 0) {
    yield* a.send(...wield);
  }
}
