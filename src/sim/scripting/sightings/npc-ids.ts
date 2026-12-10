import type { Command, Target, UseOn } from "../module/core/commands";

// no NPC has it, so a click on it finds none
const NO_NPC = 0;

/** Finds the true spawn order of the NPC in view the player takes to have the guessed one, or null. */
export interface TrueIds {
  readonly healer: (guess: number) => number | null;
  readonly runner: (guess: number) => number | null;
}

/**
 * Returns the command with the healer or runner it names by the player's guessed spawn order changed to the true one,
 * from those in view. A guess none in view holds names none, as a player can't click an NPC they can't see.
 */
export function withTrueIds(command: Command, trueIds: TrueIds): Command {
  if (command.type !== "interact") {
    return command;
  }
  const target = trueTarget(command.target, trueIds);
  return target === command.target ? command : { ...command, target };
}

function trueTarget(target: Target, trueIds: TrueIds): Target {
  if (target.kind === "healer") {
    return { ...target, id: trueIds.healer(target.id) ?? NO_NPC };
  }
  if (target.kind === "use") {
    const on = trueNpc(target.on, trueIds);
    return on === target.on ? target : { ...target, on };
  }
  if (target.kind === "cast") {
    const npc = trueNpc(target.npc, trueIds);
    return npc === target.npc ? target : { ...target, npc };
  }
  return target;
}

function trueNpc<T extends UseOn | { readonly kind: string; readonly id: number }>(npc: T, trueIds: TrueIds): T {
  if (npc.kind !== "healer" && npc.kind !== "runner") {
    return npc;
  }
  const id = trueIds[npc.kind]((npc as { readonly id: number }).id) ?? NO_NPC;
  return { ...npc, id };
}
