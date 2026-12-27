import type { PlayerApi } from "../../core/api";
import { sameTile } from "../../core/tile";
import { waveTick } from "../../core/time";
import { heardChat } from "../../utils/calls/chat-calls";

const FORTY_EIGHT = 6;
// the main's call for a 48s on them, which tells the defender to lure the 60s
const FORTY_EIGHT_CALL = "48 me";
// a 48s on the main from then on is too late for the defender's 60s lure
const LAST_CALL = 60.0;

/**
 * Watches for W10 Reg's 48s following the main before the 60s spawns, first lure or relure, and calls "48 me" once it
 * does. The main then keeps it in the pocket on (23, 31), and the defender lures the 60s instead.
 *
 * @example
 * ```ts
 * import { attackerScript } from "ba-sim";
 * import { eachTick } from "ba-sim/utils/basics";
 * import { FortyEightLure } from "ba-sim/presets";
 *
 * export default attackerScript({
 *   id: "48-watch",
 *   name: "48 watch",
 *   role: "attacker",
 *   waves: [10],
 *   *run(m) {
 *     const lure = new FortyEightLure(m);
 *     yield* eachTick(() => lure.watch(), m.waitUntilTime(57.6));
 *     if (lure.onMe) {
 *       m.note("the 48s is on me");
 *     }
 *   },
 * });
 * ```
 */
export class FortyEightLure {
  #onMe = false;

  constructor(private readonly m: PlayerApi) {}

  /** Notes the 48s in view following the main, and calls it. */
  watch(): void {
    const healer = this.m.game.healer(FORTY_EIGHT);
    const following =
      healer !== undefined &&
      !healer.dying &&
      healer.target?.kind === "player" &&
      sameTile(healer.target.position, this.m.me.position);
    if (!this.#onMe && following && this.m.game.tick < waveTick(LAST_CALL)) {
      this.#onMe = true;
      this.m.chat(FORTY_EIGHT_CALL);
    }
  }

  /** Whether the 48s followed the main before the 60s spawned. */
  get onMe(): boolean {
    return this.#onMe;
  }
}

/** Returns whether the main called the 48s on them. */
export function fortyEightOnMain(p: PlayerApi): boolean {
  return heardChat(p, FORTY_EIGHT_CALL, { role: "attacker" });
}
