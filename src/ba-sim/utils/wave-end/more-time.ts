import type { HealerApi, PlayerApi, ScriptSteps, StallName } from "../../core/api";
import { foodsToEndBy, type Spam } from "../healer/natural-ends";
import { guaranteedInterface } from "./stall-forcing";
import { capeToEnd, holdWaveEndCheck } from "./wave-end";
import { unseenDeathTicks } from "../penance/reserves";
import { chebyshev } from "../../core/tile";
import { stopWhen } from "../basics/each-tick";
import { heardChat, lastChat } from "../calls/chat-calls";

const MORE_TIME = "x";
// how many ticks before the call change the healer player counts their food, which leaves the main time to cape
const CALL_LEAD = 8;
const LATEST_CALL = 4;
// how many ticks before the change the main starts, since the cape goes on a tick before the emote
const CAPE_LEAD = 3;
// roughly how many ticks past the change the main's cape delays the wave end check
const STALL_PAST_CHANGE = 10;
// how many foods to assume that a healer out of view needs
const UNSEEN_FOODS = 2;
// how much of the called food the player must hold to call for more time
const STRANDED_FOODS = 5;
// the capes a main still has after the cooking cape, by preference; longer ones delay the wave end check too much
const CAPES: readonly StallName[] = ["ranging-cape", "herblore-cape", "strength-cape", "woodcutting-cape"];

/**
 * Returns a check to run on each tick of the last spam. It types "x" when the next call change would leave the player
 * with food that the healers still need, so the main capes over the change. It doesn't call if the healers can die by
 * about 93.0, since the main extends the call a little anyway.
 *
 * @category Requesting X
 */
export function callMoreTime(h: HealerApi, spam: Spam): () => void {
  return () => {
    const toChange = h.game.nextCallChangeTick - h.game.tick;
    const called = heardChat(h, MORE_TIME, { mine: true, withinTicks: CALL_LEAD });
    if (!called && toChange <= CALL_LEAD && toChange >= LATEST_CALL && strandsFood(h, spam, toChange)) {
      h.chat(MORE_TIME);
    }
  };
}

// whether the call would change while the player still has food that the healers need to die by the end of a cape
function strandsFood(h: HealerApi, spam: Spam, toChange: number): boolean {
  const held = h.heard === null ? 0 : h.me.count(h.heard);
  const end = h.game.nextCallChangeTick + STALL_PAST_CHANGE;
  const unseen = unseenDeathTicks(h, spam.tracker).filter((death) => death > end).length;
  const needed = foodsToEndBy(h, spam, end) + unseen * UNSEEN_FOODS;
  return held >= STRANDED_FOODS && needed > Math.max(toChange - walkTicks(h), 0);
}

// how many ticks the player walks to the nearest healer before feeding it
function walkTicks(h: HealerApi): number {
  const distances = h.game.healers
    .filter(({ dying }) => !dying)
    .map((healer) => chebyshev(healer.position, h.me.position));
  return distances.length === 0 ? Infinity : Math.floor((Math.min(...distances) - 1) / 2);
}

/** Returns whether the healer player called for more time before the next call change. */
export function moreTimeCalled(p: PlayerApi): boolean {
  const call = lastChat(p, MORE_TIME, { role: "healer" });
  return call !== undefined && p.game.nextCallChangeTick - call.tick <= CALL_LEAD;
}

/**
 * Holds the wave end check like {@link holdWaveEndCheck}. If the healer player calls "x" before a call change, capes
 * just before it, so the call lasts until the stall ends. Also reads the note and tablet to keep the force through the
 * stall.
 *
 * @category Requesting X
 */
export function* holdWithMoreTime(m: PlayerApi): ScriptSteps {
  const cape = () => CAPES.find((name) => m.me.canStall(name));
  const due = () => {
    const toChange = m.game.nextCallChangeTick - m.game.tick;
    return toChange > 1 && toChange <= CAPE_LEAD && moreTimeCalled(m) && cape() !== undefined;
  };
  while (yield* stopWhen(due, holdWaveEndCheck(m))) {
    const name = cape()!;
    m.note(`${name} for the healer's food`);
    yield* m.wearForStall(name);
    yield* capeToEnd(m, ...guaranteedInterface(m));
  }
}
