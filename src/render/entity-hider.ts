import { CombatNpc } from "../sim/penance/combat-npcs/combat-npc";

/**
 * Returns whether Entity Hider's "Hide dead NPCs" hides the NPC, which leaves out its model, overheads and menu lines.
 * In the sim it only covers fighters and rangers.
 */
export function hidesDead(npc: object, hideDeadNpcs: boolean): boolean {
  return hideDeadNpcs && npc instanceof CombatNpc && npc.dying;
}
