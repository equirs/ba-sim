import type { ActionAnimation } from "../player/appearance";

// the ticks after a combat hit that refuse a stall
const COMBAT_BLOCK_TICKS = { emote: 16, item: 8 } as const;

/** The ticks after a combat hit that refuse an emote. */
export const EMOTE_BLOCK_TICKS = COMBAT_BLOCK_TICKS.emote;

/**
 * An action the scroller uses to stall the wave's spawn checks, call changes and cannon events. It always runs its full
 * length, since nothing breaks it.
 */
export interface Stall {
  readonly ticks: number;
  /** A skillcape emote, which stalls a tick longer when started while moving. */
  readonly cape?: true;
  /** Whether the player walks on to their destination afterward. */
  readonly keepsDestination?: true;
  /** Which combat timer blocks it, if any. Skillcapes use the emotes' one. */
  readonly outOfCombat?: keyof typeof COMBAT_BLOCK_TICKS;
  /** Whether the player turns to face south, as the diary cape's emote makes them. */
  readonly facesSouth?: true;
  /** The animation the player plays, where the sim draws one. */
  readonly animation?: ActionAnimation;
}

// "in combat" marks stalls that work during combat
// after a bank pin stall, enter the pin correctly and relog to reset the counter and avoid a 10 minute lock
const STALL_TABLE = {
  "achievement-cape": { ticks: 32, cape: true, facesSouth: true }, // needs 2 clear tiles south of the player
  "cooking-cape": { ticks: 25, cape: true },
  "smithing-cape": { ticks: 20, cape: true },
  "woodcutting-cape": { ticks: 20, cape: true },
  "quest-cape": { ticks: 15, cape: true },
  "strength-cape": { ticks: 15, cape: true },
  "sailing-cape": { ticks: 15, cape: true },
  "herblore-cape": { ticks: 14, cape: true },
  "crafting-cape": { ticks: 13, cape: true },
  "fletching-cape": { ticks: 13, cape: true },
  "construction-cape": { ticks: 12, cape: true },
  "hunter-cape": { ticks: 12, cape: true },
  "fishing-cape": { ticks: 12, cape: true },
  "farming-cape": { ticks: 10, cape: true },
  "prayer-cape": { ticks: 10, cape: true },
  "runecrafting-cape": { ticks: 10, cape: true },
  "ranged-cape": { ticks: 9, cape: true },
  "banana-cape": { ticks: 9, cape: true },
  "defence-cape": { ticks: 8, cape: true },
  "max-cape": { ticks: 8, cape: true },
  "mining-cape": { ticks: 8, cape: true },
  "agility-cape": { ticks: 7, cape: true },
  "firemaking-cape": { ticks: 7, cape: true },
  "attack-cape": { ticks: 6, cape: true },
  "hitpoints-cape": { ticks: 6, cape: true },
  "slayer-cape": { ticks: 5, cape: true },
  "magic-cape": { ticks: 5, cape: true },
  "thieving-cape": { ticks: 5, cape: true },
  "mind-shield": { ticks: 1, keepsDestination: true }, // in combat
  "elemental-shield": { ticks: 1, keepsDestination: true }, // in combat
  commorb: { ticks: 2, keepsDestination: true, outOfCombat: "item", animation: "scan" },
  "nuffs-study": { ticks: 2 }, // in combat
  shrink: { ticks: 3, keepsDestination: true, animation: "shrink" }, // in combat
  "book-of-egg": { ticks: 6, animation: "preach" }, // in combat
  "uri-emote": { ticks: 13, animation: "uri", outOfCombat: "emote" },
  "fetch-rock": { ticks: 18, outOfCombat: "item", animation: "fetch" }, // interface first
  "stay-rock": { ticks: 17, outOfCombat: "item", animation: "stay" }, // interface first
  "stroke-rock": { ticks: 5, outOfCombat: "item", animation: "stroke" }, // interface first
  "wrong-pin-2x": { ticks: 20, keepsDestination: true }, // interface first; in combat
  "wrong-pin-3x": { ticks: 30, keepsDestination: true }, // interface first; in combat
} as const satisfies Record<string, Stall>;

export type StallName = keyof typeof STALL_TABLE;

export const STALLS: Readonly<Record<StallName, Stall>> = STALL_TABLE;

/** Returns the ticks after a combat hit that refuse the stall, or 0 if combat doesn't. */
export function combatBlockTicks(name: StallName): number {
  const stall: Stall = STALLS[name];
  const timer = stall.cape === true ? "emote" : stall.outOfCombat;
  return timer === undefined ? 0 : COMBAT_BLOCK_TICKS[timer];
}

/** Returns how many ticks the stall holds the wave when the player starts it, maybe while moving. */
export function stallTicks(name: StallName, moving: boolean): number {
  const stall = STALLS[name];
  return stall.ticks + (stall.cape === true && moving ? 1 : 0);
}

/**
 * Returns how many ticks the stall freezes the player. It's a tick past the wave's stall, when the events it held run,
 * so the scroller can't hold them again.
 */
export function freezeTicks(name: StallName, moving: boolean): number {
  return stallTicks(name, moving) + 1;
}
