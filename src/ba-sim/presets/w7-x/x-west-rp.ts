import type { AttackerApi, HealerApi, ScriptSteps } from "../../core/api";
import { tile } from "../../core/tile";
import { TICK, waveTick } from "../../core/time";
import { stopWhen } from "../../utils/basics/each-tick";
import { chatCalls } from "../../utils/calls/chat-calls";
import { rpHealerOn } from "../../utils/calls/rp-lures";
import { feedUpTo } from "../../utils/healer/healers";
import { narniaRps } from "../../utils/healer/narnia";
import { livingHealer } from "../../utils/penance/last-seen";

const TWENTY_FOUR = 4;
// call it from the second call until you leave the west side
const CALL_FROM = 30.0;
const CALL_UNTIL = 42.0;
// 24s needs an rp if poison won't kill it by the 2x end
const ON_TIME = 66.0;
const ON_ME = "24s rp w";
const NARNIA = "24s narnia";
const WEST_CALL = /^24s (rp w|narnia)$/i;

/**
 * Returns a check to run every tick, which types "24s rp w" if the 24s follows you on the west side, or "24s narnia"
 * if it wanders off there. Healer can't see it from the dispenser.
 */
export function callXSevenWestRp(a: AttackerApi): () => void {
  let called = false;
  return () => {
    if (called || a.time < CALL_FROM - TICK / 2 || a.time > CALL_UNTIL || chatCalls(a, WEST_CALL).length > 0) {
      return;
    }
    const byTick = waveTick(ON_TIME);
    const onMe = rpHealerOn(a, byTick)?.id === TWENTY_FOUR;
    if (onMe || narniaRps(a, byTick).some(({ id }) => id === TWENTY_FOUR)) {
      called = true;
      a.chat(onMe ? ON_ME : NARNIA);
    }
  };
}

/** Returns whether an attacker called the 24s on the west side. */
export function xSevenWestRpCalled(h: HealerApi): boolean {
  return chatCalls(h, WEST_CALL, { role: "attacker" }).length > 0;
}

// it usually waits by the attackers' dark bow tiles, around (26,38). Between them, you see the whole west side from these
const LOOK_FROM = [tile(34, 37), tile(28, 33)];
const FOODS = 3;

/** Goes west for the 24s that an attacker called, unless it already died. */
export function* feedXSevenWestRp(h: HealerApi): ScriptSteps {
  const seen = () => livingHealer(h, TWENTY_FOUR) !== undefined;
  if (h.game.healer(TWENTY_FOUR)?.dying === true) {
    return;
  }
  h.note("went west for the 24s");
  for (const at of LOOK_FROM) {
    if (!seen()) {
      yield* stopWhen(seen, h.walkTo(at));
    }
  }
  yield* feedUpTo(h, TWENTY_FOUR, FOODS);
}
