import type { Game } from "../game";
import { FixedRolls } from "./fixed-rolls";

/**
 * Throws if a wave with fixed rolls has choices left that can't happen anymore, since its runner or healer is gone or
 * the wave is over. Does nothing for a seeded wave.
 */
export function checkChoicesUsed(game: Game): void {
  if (!(game.rolls instanceof FixedRolls)) {
    return;
  }
  const unused = [...unusedRunnerMoves(game), ...unusedHealerChoices(game, game.rolls), ...unusedCalls(game)];
  if (unused.length > 0) {
    throw new Error(`choices never used: ${unused.join("; ")}`);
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

function unusedHealerChoices(game: Game, { healers }: FixedRolls): string[] {
  const diedOn = game.healers.deathTicks();
  return healers
    .filter(({ id }) => isOver(game) || diedOn[id - 1] !== null)
    .flatMap((healer) => healer.left().map((choice) => `healer ${healer.id} to ${choice}`));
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
