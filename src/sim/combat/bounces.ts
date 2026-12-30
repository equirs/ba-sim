import { BOUNCE_RANGE } from "../../ba-sim/mechanics";
import { searchOrder } from "../cannon/egg-targets";
import type { Game } from "../game";
import { hasLineOfSight } from "../map/line-of-sight";
import type { CombatNpc } from "../penance/combat-npcs/combat-npc";
import { chebyshev } from "../tile";

const BOUNCES = 2;

/** Returns the npcs the venator's arrow bounces to in turn. It can come back to the first target unless it kills it. */
export function bounceTargets(game: Game, first: CombatNpc, killsFirst: boolean): CombatNpc[] {
  const targets: CombatNpc[] = [];
  let last = first;
  while (targets.length < BOUNCES) {
    const near = [...game.combat.fighter.list, ...game.combat.ranger.list].filter(
      (npc) => npc !== last && !npc.dying && !(killsFirst && npc === first) && reaches(game, last, npc),
    );
    const next = searchOrder(game, near)[0];
    if (next === undefined) {
      break;
    }
    targets.push(next);
    last = next;
  }
  return targets;
}

function reaches(game: Game, from: CombatNpc, to: CombatNpc): boolean {
  return chebyshev(from.position, to.position) <= BOUNCE_RANGE && hasLineOfSight(game.map, from.position, to.position);
}
