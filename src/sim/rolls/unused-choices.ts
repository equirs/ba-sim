import type { Game } from "../game";
import type { ChoosingKind } from "./fixed-choices";
import { FixedRolls } from "./fixed-rolls";

/** A wave had fixed choices that never happened. */
export class UnusedChoicesError extends Error {}

/**
 * Throws if a wave with fixed rolls has choices left that can't happen anymore, since the npc is gone or the wave is
 * over. Does nothing for a seeded wave.
 */
export function checkChoicesUsed(game: Game): void {
  if (!(game.rolls instanceof FixedRolls)) {
    return;
  }
  const unused = [
    ...unusedRunnerMoves(game),
    ...unusedNpcChoices(game, game.rolls),
    ...unusedMisses(game, game.rolls),
    ...unusedCalls(game),
  ];
  if (unused.length > 0) {
    throw new UnusedChoicesError(`choices never used: ${unused.join("; ")}`);
  }
}

function unusedRunnerMoves(game: Game): string[] {
  return game.options.runnerMovements.flatMap((moves, i) => {
    const runner = game.runners.byId(i + 1);
    const gone = runner !== undefined && (runner.dying || !game.runners.list.includes(runner));
    const left = moves.slice(runner?.freeMovements.length ?? 0);
    return left !== "" && (gone || isOver(game)) ? [`runner ${i + 1} moving "${left}"`] : [];
  });
}

function unusedNpcChoices(game: Game, { npcs }: FixedRolls): string[] {
  return npcs
    .filter((npc) => isOver(game) || hasDied(game, npc))
    .flatMap((npc) => npc.left().map((choice) => `${npc.kind} ${npc.id} to ${choice}`));
}

function unusedMisses(game: Game, { misses }: FixedRolls): string[] {
  return misses.filter((npc) => isOver(game) || hasDied(game, npc)).map(({ kind, id }) => `a miss on ${kind} ${id}`);
}

function hasDied(game: Game, { kind, id }: { readonly kind: ChoosingKind; readonly id: number }): boolean {
  if (kind === "healer") {
    return game.healers.deathTicks()[id - 1] !== null;
  }
  const { out, list } = game.combat[kind];
  return id <= out && !list.some((npc) => npc.id === id && !npc.dying);
}

function unusedCalls(game: Game): string[] {
  return Object.entries(game.options.forcedCalls ?? {}).flatMap(([role, calls]) => {
    const left = calls.slice(game.callStarts.length);
    return isOver(game) && left.length > 0 ? [`the ${role} call ${left.join(", ")}`] : [];
  });
}

function isOver(game: Game): boolean {
  return game.waveEndTick !== null;
}
