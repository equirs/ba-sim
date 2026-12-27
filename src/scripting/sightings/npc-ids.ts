import type { Command, Target } from "../../ba-sim/core/commands";

// no NPC has it, so a click on it finds none
const NO_NPC = 0;

type NpcKind = "healer" | "runner" | "fighter" | "ranger";

/** Finds the true spawn order of the NPC of each kind in view the player takes to have the guessed one, or null. */
export type TrueIds = Readonly<Record<NpcKind, (guess: number) => number | null>>;

/**
 * Returns the command with the NPC it names by the player's guessed spawn order changed to the true one, from those in
 * view. A guess none in view holds names none, as a player can't click an NPC they can't see.
 */
export function withTrueIds(command: Command, trueIds: TrueIds): Command {
  if (command.type !== "interact") {
    return command;
  }
  const target = trueTarget(command.target, trueIds);
  return target === command.target ? command : { ...command, target };
}

function trueTarget(target: Target, trueIds: TrueIds): Target {
  switch (target.kind) {
    case "healer":
      return { ...target, id: trueId(trueIds, "healer", target.id) };
    case "attack":
      return { ...target, id: trueId(trueIds, target.npc, target.id) };
    case "use": {
      const on = trueNpc(target.on, trueIds);
      return on === target.on ? target : { ...target, on };
    }
    case "cast": {
      const npc = trueNpc(target.npc, trueIds);
      return npc === target.npc ? target : { ...target, npc };
    }
    default:
      return target;
  }
}

/** Returns the target with the NPC's guessed spawn order changed to the true one, as {@link withTrueIds} does. */
export function trueNpc<T extends { readonly kind: string }>(npc: T, trueIds: TrueIds): T {
  if (!isNpcKind(npc.kind)) {
    return npc;
  }
  return { ...npc, id: trueId(trueIds, npc.kind, (npc as T & { readonly id: number }).id) };
}

function trueId(trueIds: TrueIds, kind: NpcKind, guess: number): number {
  return trueIds[kind](guess) ?? NO_NPC;
}

function isNpcKind(kind: string): kind is NpcKind {
  return kind === "healer" || kind === "runner" || kind === "fighter" || kind === "ranger";
}
