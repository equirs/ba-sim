import type { Game } from "../game";
import type { CombatNpc } from "./combat-npcs/combat-npc";
import type { Healer } from "./healers/healer";
import type { Runner } from "./runners/runner";

export type Penance = Runner | Healer | CombatNpc;

/** Returns every penance in the arena, grouped by kind. */
export function penanceOf({ runners, healers, combat }: Game): Penance[] {
  return [...runners.list, ...healers.list, ...combat.fighter.list, ...combat.ranger.list];
}
