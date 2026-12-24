import type { HealerApi, PlayerApi, ScriptSteps, StallName } from "../../core/api";
import { foodsToEndBy, type Spam } from "../healer/natural-ends";
import { guaranteedInterface } from "./stall-forcing";
import { capeToEnd, holdWaveEndCheck } from "./wave-end";
import { unseenDeaths } from "../penance/reserves";
import { chebyshev } from "../../core/tile";
import { stopWhen } from "../basics/each-tick";
import { heardChat, lastChat } from "../calls/chat-calls";

const MORE_TIME = "x";
// how long before the call change the healer player sizes up its food, which leaves the main time to cape
const CALL_LEAD = 8;
const LATEST_CALL = 4;
// how long before the change the main starts, wearing the cape a tick ahead of the emote
const CAPE_LEAD = 3;
// about how long the main's cape holds the wave end check past the change
const STALL_PAST_CHANGE = 10;
// the foods a healer out of view is taken to need
const UNSEEN_FOODS = 2;
// the called food the player has to hold for a call
const STRANDED_FOODS = 5;
// the capes a main still carries after the cooking cape, by preference. Longer ones hold the wave end check for too long.
const CAPES: readonly StallName[] = ["ranged-cape", "herblore-cape", "strength-cape", "woodcutting-cape"];

/**
 * Returns a check to run each tick of the last spam. It types "x" when the next call change would leave the player with
 * food the healers still need, so the main capes over it. There's no call when the healers can die around 93.0 or
 * sooner, since the main extends the call a little anyway.
 *
 * @category Asking for more time
 */
export function callMoreTime(h: HealerApi, spam: Spam): () => void {
  return () => {
    const toChange = h.game.nextCallChange - h.game.tick;
    const called = heardChat(h, MORE_TIME, { mine: true, within: CALL_LEAD });
    if (!called && toChange <= CALL_LEAD && toChange >= LATEST_CALL && strandsFood(h, spam, toChange)) {
      h.chat(MORE_TIME);
    }
  };
}

// whether the call would change with food left that the healers need to die by the end of a cape
function strandsFood(h: HealerApi, spam: Spam, toChange: number): boolean {
  const held = h.heard === null ? 0 : h.me.count(h.heard);
  const end = h.game.nextCallChange + STALL_PAST_CHANGE;
  const unseen = unseenDeaths(h, spam.tracker).filter((death) => death > end).length;
  const needed = foodsToEndBy(h, spam, end) + unseen * UNSEEN_FOODS;
  return held >= STRANDED_FOODS && needed > Math.max(toChange - walkTicks(h), 0);
}

// how long the player walks to the nearest healer before it can feed
function walkTicks(h: HealerApi): number {
  const distances = h.game.healers
    .filter(({ dying }) => !dying)
    .map((healer) => chebyshev(healer.position, h.me.position));
  return distances.length === 0 ? Infinity : Math.floor((Math.min(...distances) - 1) / 2);
}

/** Returns whether the healer player called for more time before the coming call change. */
export function moreTimeCalled(p: PlayerApi): boolean {
  const call = lastChat(p, MORE_TIME, { role: "healer" });
  return call !== undefined && p.game.nextCallChange - call.tick <= CALL_LEAD;
}

/**
 * Holds the wave end check as {@link holdWaveEndCheck} does, and capes just before a call change the healer player
 * called "x" for, so the call lasts until the stall ends. The note and tablet go with it to keep the force.
 *
 * @category Asking for more time
 */
export function* holdWithMoreTime(m: PlayerApi): ScriptSteps {
  const cape = () => CAPES.find((name) => m.me.canStall(name));
  const due = () => {
    const toChange = m.game.nextCallChange - m.game.tick;
    return toChange > 1 && toChange <= CAPE_LEAD && moreTimeCalled(m) && cape() !== undefined;
  };
  while (yield* stopWhen(due, holdWaveEndCheck(m))) {
    const name = cape()!;
    m.note(`${name} for the healer's food`);
    yield* m.wearForStall(name);
    yield* capeToEnd(m, ...guaranteedInterface(m));
  }
}
