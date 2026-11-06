/**
 * How a stall holds up the scroller's queue. A running stall holds everything, and always runs its full length. An open
 * interface holds spawn checks and death messages, and a shot or hopper load dismisses it. A stack of interfaces holds the
 * same things, and has enough left that shots and loads never clear it.
 */
export type StallKind = "running" | "open-interface" | "stacked";

/** An action the scroller uses to stall the wave's spawn checks and call changes. */
export interface Stall {
  readonly ticks: number;
  /** A skillcape emote, which stalls a tick longer when started while moving. */
  readonly cape?: true;
  /** Whether the player walks on to their destination afterward. */
  readonly keepsDestination?: true;
  readonly kind?: StallKind;
}

// "in combat" stalls work during combat, and "after the HP bar is gone" means 5s after combat
// after a bank pin stall, enter the pin correctly and relog to reset the counter and avoid a 10 minute lock
const STALL_TABLE = {
  "achievement-cape": { ticks: 32, cape: true }, // needs 2 clear tiles south of the player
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
  "stacked-interface": { ticks: 1, keepsDestination: true, kind: "stacked" }, // e.g. notes under a stone tablet
  "scrawled-note": { ticks: 1, keepsDestination: true, kind: "open-interface" },
  commorb: { ticks: 2, keepsDestination: true },
  "nuffs-study": { ticks: 2, keepsDestination: true }, // in combat
  shrink: { ticks: 3, keepsDestination: true }, // in combat
  "book-of-egg": { ticks: 6 }, // in combat
  "uri-emote": { ticks: 13 }, // unverified length
  "fetch-rock": { ticks: 18 }, // interface first; after the HP bar is gone
  "stay-rock": { ticks: 17 }, // interface first; after the HP bar is gone
  "stroke-rock": { ticks: 5 }, // interface first; after the HP bar is gone
  "wrong-pin-2x": { ticks: 20, keepsDestination: true }, // interface first; in combat
  "wrong-pin-3x": { ticks: 30, keepsDestination: true }, // interface first; in combat
} as const satisfies Record<string, Stall>;

export type StallName = keyof typeof STALL_TABLE;

export const STALLS: Readonly<Record<StallName, Stall>> = STALL_TABLE;

/** Returns how many ticks the stall lasts for the player, who may be moving. */
export function stallTicks(name: StallName, moving: boolean): number {
  const stall = STALLS[name];
  return stall.ticks + (stall.cape === true && moving ? 1 : 0);
}
