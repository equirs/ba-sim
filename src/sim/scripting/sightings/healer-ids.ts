import type { Command, Target } from "../module/core/commands";

// no healer has it, so a click on it finds none
const NO_HEALER = 0;

/**
 * Returns the command with the healer it names by the player's guessed spawn order changed to the true one, from the
 * healers in view. A guess no healer in view holds names no healer, as a player can't click a healer they can't see.
 */
export function withTrueHealer(command: Command, trueId: (guess: number) => number | null): Command {
  if (command.type !== "interact") {
    return command;
  }
  const target = trueTarget(command.target, (guess) => trueId(guess) ?? NO_HEALER);
  return target === command.target ? command : { ...command, target };
}

function trueTarget(target: Target, trueId: (guess: number) => number): Target {
  if (target.kind === "healer") {
    return { ...target, id: trueId(target.id) };
  }
  if (target.kind === "use" && target.on.kind === "healer") {
    return { ...target, on: { ...target.on, id: trueId(target.on.id) } };
  }
  if (target.kind === "cast" && target.npc.kind === "healer") {
    return { ...target, npc: { ...target.npc, id: trueId(target.npc.id) } };
  }
  return target;
}
