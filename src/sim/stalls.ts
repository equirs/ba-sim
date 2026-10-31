/** An action the scroller uses to stall the wave's spawn checks and call changes. */
export interface Stall {
  readonly ticks: number;
  /** A skillcape emote, which stalls a tick longer when started while moving. */
  readonly cape?: true;
  /** Whether the player walks on to their destination afterward. */
  readonly keepsDestination?: true;
}

// lengths from the stall table in the plan doc; the Uri emote's is unverified
const STALL_TABLE = {
  "achievement-cape": { ticks: 32, cape: true },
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
  "mind-shield": { ticks: 1, keepsDestination: true },
  commorb: { ticks: 2, keepsDestination: true },
  "nuffs-study": { ticks: 2, keepsDestination: true },
  shrink: { ticks: 3, keepsDestination: true },
  "book-of-egg": { ticks: 6 },
  "uri-emote": { ticks: 13 },
  "fetch-rock": { ticks: 18 },
  "stay-rock": { ticks: 17 },
  "stroke-rock": { ticks: 5 },
  "wrong-pin-2x": { ticks: 20, keepsDestination: true },
  "wrong-pin-3x": { ticks: 30, keepsDestination: true },
} as const satisfies Record<string, Stall>;

export type StallName = keyof typeof STALL_TABLE;

export const STALLS: Readonly<Record<StallName, Stall>> = STALL_TABLE;

/** Returns how many ticks the stall lasts for the player, who may be moving. */
export function stallTicks(name: StallName, moving: boolean): number {
  const stall = STALLS[name];
  return stall.ticks + (stall.cape === true && moving ? 1 : 0);
}
