import type { PresetWave } from "../../src/scripting/preset";
import type { CallShorthand } from "../../src/scripting/run/fixed-shorthand";
import { formatMisses, formatRunners, parseMisses, words } from "../../src/scripting/run/fixed-shorthand";
import { playFixed, type FixedWave, type NpcShorthand } from "../../src/scripting/run/play-fixed";
import type { SweepResult } from "../../src/scripting/run/sweep";
import type { Game } from "../../src/sim/game";
import type { ChoosingKind } from "../../src/sim/rolls/fixed-choices";
import type { FixedRolls } from "../../src/sim/rolls/fixed-rolls";
import { ImpossibleChoiceError } from "../../src/sim/rolls/npc-choices";
import { UnusedChoicesError } from "../../src/sim/rolls/unused-choices";

/** The part of a fixed wave with each kind's choices. */
export const NPC_PARTS = { healer: "healers", fighter: "fighters", ranger: "rangers" } as const;

/** A wave of fixed choices that plays through, and how it went. */
export interface SettledWave {
  readonly fixed: FixedWave;
  readonly result: SweepResult;
}

/**
 * Plays the choices, and drops the ones that can't happen or go unused until the wave plays through. A recorded wave can
 * need this, since rolls it doesn't record (e.g. damage) change what players and penance do.
 */
export function settle(team: PresetWave, start: FixedWave): SettledWave {
  let fixed = start;
  for (;;) {
    let game: Game | null = null;
    try {
      const result = playFixed(team, fixed, (played) => (game = played));
      return { fixed, result };
    } catch (error) {
      if (game === null) {
        throw error;
      }
      const next = withoutFailed(fixed, game, error);
      // e.g. a runner that never moves, but has to be listed for the ones after it
      if (JSON.stringify(next) === JSON.stringify(fixed)) {
        throw error;
      }
      fixed = next;
    }
  }
}

function withoutFailed(fixed: FixedWave, game: Game, error: unknown): FixedWave {
  if (error instanceof ImpossibleChoiceError) {
    const { kind, id } = error.npc;
    const choices = words(fixed[NPC_PARTS[kind]]![id]!);
    const taken = takenBy(game, kind, id);
    // the targets after a roam can still happen, but not those after another target
    const kept = choices[taken]!.includes("(") ? choices.filter((_, i) => i !== taken) : choices.slice(0, taken);
    return withNpc(fixed, kind, id, kept);
  }
  if (error instanceof UnusedChoicesError) {
    return onlyUsed(fixed, game);
  }
  throw error;
}

/** Returns the wave with the npc's choices replaced, or without the npc if there are none. */
export function withNpc(fixed: FixedWave, kind: ChoosingKind, id: number, choices: readonly string[]): FixedWave {
  const part = NPC_PARTS[kind];
  const others = Object.entries(fixed[part] ?? {}).filter(([other]) => Number(other) !== id);
  const own = choices.length === 0 ? [] : [[id, choices.join(" ")] as const];
  return { ...fixed, [part]: Object.fromEntries([...others, ...own]) };
}

function onlyUsed(fixed: FixedWave, game: Game): FixedWave {
  const runners = words(fixed.runners ?? "").map((moves, i) => {
    const used = game.runners.byId(i + 1)?.freeMovements.length ?? 0;
    return moves.slice(0, used);
  });
  const usedBy = (kind: ChoosingKind): NpcShorthand =>
    Object.fromEntries(
      Object.entries(fixed[NPC_PARTS[kind]] ?? {}).map(([id, choices]) => {
        const used = words(choices).slice(0, takenBy(game, kind, Number(id)));
        return [id, used.join(" ")];
      }),
    );
  const calls = Object.entries(fixed.calls ?? {}).map(([role, called]: [string, string]) => [
    role,
    words(called).slice(0, game.callStarts.length).join(" "),
  ]);
  return {
    ...fixed,
    runners: formatRunners(runners),
    healers: usedBy("healer"),
    fighters: usedBy("fighter"),
    rangers: usedBy("ranger"),
    misses: usedMisses(fixed, game),
    calls: Object.fromEntries(calls) as CallShorthand,
  };
}

// drops the misses that are still to come
function usedMisses(fixed: FixedWave, game: Game): string {
  const used = parseMisses(fixed.misses ?? "");
  for (const left of (game.rolls as FixedRolls).misses) {
    used.splice(
      used.findIndex(({ kind, id }) => kind === left.kind && id === left.id),
      1,
    );
  }
  return formatMisses(used);
}

function takenBy(game: Game, kind: ChoosingKind, id: number): number {
  return (game.rolls as FixedRolls).npcs.find((npc) => npc.kind === kind && npc.id === id)!.taken;
}
