import type { ActionAnimation } from "../player/appearance";
import type { StallName } from "../../ba-sim/core/items";
import { isCapeStall, STALL_TICKS } from "../../ba-sim/mechanics";

export type { StallName } from "../../ba-sim/core/items";

// the ticks after a combat hit that refuse a stall
const COMBAT_BLOCK_TICKS = { emote: 16, item: 8 } as const;

/** The ticks after a combat hit that refuse an emote. */
export const EMOTE_BLOCK_TICKS = COMBAT_BLOCK_TICKS.emote;

/**
 * An action the scroller uses to stall the wave's spawn checks, call changes and cannon events. It always runs its full
 * length (`STALL_TICKS`), since nothing breaks it.
 */
export interface Stall {
  /** Whether the player keeps walking to their destination, though the ticks' clicks are lost. */
  readonly keepsDestination?: true;
  /** Whether the bank PIN pad opens again on the stall's last tick. */
  readonly reopensPinPad?: true;
  /** Whether the stall ends with the shrink-me-quick's message box. */
  readonly opensShrinkBox?: true;
  /** Which combat timer blocks it, if any. Skillcapes use the emotes' one. */
  readonly outOfCombat?: keyof typeof COMBAT_BLOCK_TICKS;
  /** Whether the player turns to face south, as the diary cape's emote makes them. */
  readonly facesSouth?: true;
  /** The animation the player plays, where the sim draws one. */
  readonly animation?: ActionAnimation;
}

/** The traits of the stalls that have any, besides the skillcapes' own. */
export const STALLS: Readonly<Partial<Record<StallName, Stall>>> = {
  "achievement-cape": { facesSouth: true },
  "mind-shield": { keepsDestination: true },
  "elemental-shield": { keepsDestination: true },
  commorb: { outOfCombat: "item", animation: "scan" },
  shrink: { keepsDestination: true, opensShrinkBox: true, animation: "shrink" },
  "nuffs-study": { keepsDestination: true },
  "book-of-egg": { animation: "preach" },
  "uri-emote": { animation: "uri", outOfCombat: "emote" },
  // the pet rock's options and the bank PIN open an interface first
  "fetch-rock": { outOfCombat: "item", animation: "fetch" },
  "stay-rock": { outOfCombat: "item", animation: "stay" },
  "stroke-rock": { outOfCombat: "item", animation: "stroke" },
  // after a bank pin stall, enter the pin correctly and relog to reset the counter and avoid a 10 minute lock
  "wrong-pin-2x": { keepsDestination: true, reopensPinPad: true },
  "wrong-pin-3x": { keepsDestination: true, reopensPinPad: true },
};

/** Returns the ticks after a combat hit that refuse the stall, or 0 if combat doesn't. */
export function combatBlockTicks(name: StallName): number {
  const timer = isCapeStall(name) ? "emote" : STALLS[name]?.outOfCombat;
  return timer === undefined ? 0 : COMBAT_BLOCK_TICKS[timer];
}

/** Returns how many ticks the stall holds the wave. A skillcape emote started while moving holds it a tick longer. */
export function stallTicks(name: StallName, moving: boolean): number {
  return STALL_TICKS[name] + (isCapeStall(name) && moving ? 1 : 0);
}

/**
 * Returns how many ticks the stall freezes the player. It's a tick past the wave's stall, when the events it held run,
 * so the scroller can't hold them again.
 */
export function freezeTicks(name: StallName, moving: boolean): number {
  return stallTicks(name, moving) + 1;
}
