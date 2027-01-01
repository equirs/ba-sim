import { EGG_ITEMS, FOODS, POISON_FOODS } from "../../sim/items/items";
import type { PlayerLure } from "../../sim/penance/healers/healer-control";
import type { CombatNpcId, NpcChoice } from "../../sim/rolls/fixed-choices";
import { tile } from "../../sim/tile";
import { ATTACK_STYLES, type ForcedCalls } from "../../sim/wave/calls";
import { waveSeconds, waveTick } from "../../sim/wave/schedule";

const PLAYERS: Readonly<Record<string, PlayerLure>> = {
  m: "main",
  s: "second",
  h: "healer",
  c: "collector",
  d: "defender",
};
const ROAM = /^(\d+(?:\.\d)?)?\((-?\d+),(-?\d+)\)$/;

/** Splits shorthand into its choices, which spaces separate. */
export function words(text: string): string[] {
  return text.split(" ").filter((word) => word !== "");
}

/**
 * Parses an npc's choices in order: a player (m, s, h, c or d), a runner's number, or a tile to roam to. A roam starts
 * once the npc is idle, or at the time in front of it (e.g. "d 2 m 48.0(30,45)").
 */
export function parseNpc(text: string): NpcChoice[] {
  return words(text).map((word) => {
    const player = PLAYERS[word];
    if (player !== undefined) {
      return { kind: "player", player };
    }
    if (/^\d+$/.test(word)) {
      return { kind: "runner", runner: Number(word) };
    }
    const [, time, x, y] = ROAM.exec(word) ?? [];
    if (x === undefined || y === undefined) {
      throw new Error(`"${word}" isn't a player, a runner or a tile`);
    }
    const to = tile(Number(x), Number(y));
    return time === undefined ? { kind: "roam", to } : { kind: "roam", to, on: waveTick(Number(time)) };
  });
}

/** Writes an npc's choice as shorthand. */
export function formatNpcChoice(choice: NpcChoice): string {
  switch (choice.kind) {
    case "player":
      return Object.keys(PLAYERS).find((letter) => PLAYERS[letter] === choice.player)!;
    case "runner":
      return String(choice.runner);
    case "roam":
      return `${choice.on === undefined ? "" : waveSeconds(choice.on).toFixed(1)}(${choice.to.x},${choice.to.y})`;
  }
}

/** Parses fighters (f) and rangers (r) by spawn order, with a count for more than one miss, e.g. "r7 f7x2". */
export function parseMisses(text: string): CombatNpcId[] {
  return words(text).flatMap((word) => {
    const [, letter, id, count = "1"] = /^([fr])(\d+)(?:x([1-9]\d*))?$/.exec(word) ?? [];
    if (letter === undefined) {
      throw new Error(`"${word}" isn't a fighter or ranger, e.g. f7 or r7x2`);
    }
    const npc: CombatNpcId = { kind: letter === "f" ? "fighter" : "ranger", id: Number(id) };
    return Array.from({ length: Number(count) }, () => npc);
  });
}

/** Writes each runner's moves, up to the last runner that moved. One before it without moves gets the default, south. */
export function formatRunners(runners: readonly string[]): string {
  const moved = runners.slice(0, runners.map((moves) => moves !== "").lastIndexOf(true) + 1);
  return moved.map((moves) => moves || "s").join(" ");
}

/** Writes misses as shorthand, with each fighter's or ranger's counted together. */
export function formatMisses(misses: readonly CombatNpcId[]): string {
  const counts = new Map<string, number>();
  for (const { kind, id } of misses) {
    const npc = `${kind === "fighter" ? "f" : "r"}${id}`;
    counts.set(npc, (counts.get(npc) ?? 0) + 1);
  }
  return [...counts].map(([npc, count]) => (count === 1 ? npc : `${npc}x${count}`)).join(" ");
}

/** Each role's calls in order, by the start of their names, e.g. `{ d: "t w", a: "acc def" }`. */
export interface CallShorthand {
  readonly a?: string;
  readonly h?: string;
  readonly c?: string;
  readonly d?: string;
}

/** Each role's calls by its letter, named as in the shorthand. */
export const CALLS = { a: ATTACK_STYLES, h: POISON_FOODS, c: EGG_ITEMS, d: FOODS } as const;

/** Parses each role's calls. */
export function parseCalls(calls: CallShorthand): ForcedCalls {
  return {
    attacker: callsOf(CALLS.a, calls.a),
    healer: callsOf(CALLS.h, calls.h),
    collector: callsOf(CALLS.c, calls.c),
    defender: callsOf(CALLS.d, calls.d),
  };
}

/** Writes a call as the shortest start of its name that no other call has. */
export function formatCall(call: string, options: readonly string[]): string {
  const name = shortName(call);
  const others = options.filter((option) => option !== call).map(shortName);
  const lengths = Array.from({ length: name.length }, (_, i) => i + 1);
  return name.slice(
    0,
    lengths.find((length) => !others.some((other) => other.startsWith(name.slice(0, length)))),
  );
}

function callsOf<T extends string>(options: readonly T[], text = ""): T[] {
  const calls = words(text).map((word) => {
    const [call, ...others] = options.filter((option) => shortName(option).startsWith(word));
    if (call === undefined || others.length > 0) {
      throw new Error(`"${word}" must match one of ${options.map(shortName).join(", ")}`);
    }
    return call;
  });
  if (calls.some((call, i) => call === calls[i - 1])) {
    throw new Error(`"${text}" repeats a call, but calls always change`);
  }
  return calls;
}

function shortName(call: string): string {
  return call.replace("poisoned-", "");
}
