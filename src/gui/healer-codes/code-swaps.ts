import type { EggItem } from "../../sim/items/items";
import type { PlayerSpray } from "../../sim/penance/healers/healers";
import type { Player } from "../../sim/player/player";
import type { CodeSwap, HealerCode } from "../../scripting/script-info";
import { tickAtOrAfter } from "./code-status";
import type { CodeAims } from "./code-statuses";

/** What a code's swaps read from the wave. */
export interface SwapState {
  readonly sprays: readonly PlayerSpray[];
  readonly firstEgg: EggItem | undefined;
  /** The chat lines the player has seen, in lower case. */
  readonly chat: readonly string[];
}

/** The code being played: its text and aims. */
export interface PlayedCode extends CodeAims {
  readonly text: string;
}

/**
 * Returns the code being played: the first swap whose call or event happened, with the code's end unless its own, and
 * the code's late poisons. Without a state, no swap applies.
 */
export function playedCode(code: HealerCode, state: SwapState | null, player: Player): PlayedCode {
  const swap = state === null ? undefined : code.swaps?.find((each) => swapped(each, state, player));
  return { text: (swap ?? code).text, end: swap?.end ?? code.end ?? null, latePoison: code.latePoison ?? [] };
}

function swapped(swap: CodeSwap, { sprays, firstEgg, chat }: SwapState, player: Player): boolean {
  if ("firstEgg" in swap) {
    return swap.firstEgg === firstEgg;
  }
  if ("chat" in swap) {
    return swap.chat.some((call) => chat.includes(call.toLowerCase()));
  }
  const by = tickAtOrAfter(swap.before);
  return sprays.some((spray) => spray.healer === swap.sprayedBy && spray.player === player && spray.tick < by);
}
