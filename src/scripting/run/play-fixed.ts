import type { Game } from "../../sim/game";
import type { HitRolls, NpcChoiceLists } from "../../sim/rolls/fixed-choices";
import { waveTick } from "../../sim/wave/schedule";
import { presetWave, type Preset, type PresetWave } from "../preset";
import { parseCalls, parseMisses, parseNpc, words, type CallShorthand } from "./fixed-shorthand";
import { play, type SweepResult } from "./sweep";

/** The choices of one kind of npc by spawn order, e.g. `{ 4: "m 2 d", 6: "d 48.0(30,45)" }`. */
export type NpcShorthand = Readonly<Record<number, string>>;

/** A wave's fixed choices in shorthand. Anything left out has a default (see `FixedRolls`). */
export interface FixedWave {
  /** Each runner's free movements in spawn order, e.g. "s e ww". They move south after these. */
  readonly runners?: string;
  readonly healers?: NpcShorthand;
  /** Fighters roam only before their first target, and pick a new one every 10 ticks. */
  readonly fighters?: NpcShorthand;
  /** Like the fighters. */
  readonly rangers?: NpcShorthand;
  readonly calls?: CallShorthand;
  /** The fighters and rangers that the players' next hit misses, e.g. "r7 f7 f7" for one miss and two. */
  readonly misses?: string;
  readonly playerHits?: HitRolls;
  readonly penanceHits?: HitRolls;
  /** Whether the attackers start the wave potted, which they do by default. */
  readonly potted?: boolean;
  /** The time to stop at. A wave that ends earlier stops there. */
  readonly until?: number;
}

/**
 * Plays a preset, or its wave with changed scripts, from fixed choices instead of a seed. Calls `onTick` after each tick.
 * Throws if a choice can't happen, or if one never got used once it no longer can.
 *
 * @example
 * ```ts
 * playFixed(preset("Standard", 9), { runners: "s s w", healers: { 4: "m 2 d" }, until: 42.0 });
 * ```
 */
export function playFixed(
  team: Preset | PresetWave,
  fixed: FixedWave = {},
  onTick?: (game: Game) => void,
): SweepResult {
  const { playerHits = "average", penanceHits = "average" } = fixed;
  const fixedChoices = {
    healers: parseNpcs(fixed.healers),
    fighters: parseNpcs(fixed.fighters),
    rangers: parseNpcs(fixed.rangers),
    misses: parseMisses(fixed.misses ?? ""),
    playerHits,
    penanceHits,
  };
  const options = {
    ...("seats" in team ? presetWave(team) : team),
    depth: 0,
    attackersPotted: fixed.potted ?? true,
    forcedCalls: parseCalls(fixed.calls ?? {}),
    game: { fixedChoices },
    ...(fixed.until === undefined ? {} : { maxTicks: waveTick(fixed.until) }),
  };
  return play(options, words(fixed.runners ?? "").map(runnerMoves), onTick);
}

function parseNpcs(npcs: NpcShorthand = {}): NpcChoiceLists {
  return Object.fromEntries(Object.entries(npcs).map(([id, choices]) => [id, parseNpc(choices)]));
}

function runnerMoves(word: string): string {
  if (!/^[swe]+$/.test(word)) {
    throw new Error(`"${word}" isn't a runner's moves (s, w or e)`);
  }
  return word;
}
