import type { CombatNpcView, PlayerApi } from "../core/api";
import { chebyshev } from "../core/tile";
import { livingCombatNpc, ownHitsKill } from "./combat-npcs";

// how far the venator bow's arrows bounce from the npc they hit
const BOUNCE_RANGE = 2;
const VENATOR_RANGE = 6;

// the tiles a walking npc may cover before the shot, which goes off a tick after the choice
const drift = ({ moving }: CombatNpcView) => (moving ? 1 : 0);

/**
 * Returns the venator bow when the npc is in its range and another fighter or ranger will still be close enough for its
 * bounces when the shot goes off, else the bow. Leaves a tile of margin for each npc walking, and skips npcs the
 * player's own hits in flight will kill.
 */
export function bowFor(a: PlayerApi, { kind, id }: CombatNpcView): "venator" | "bow" {
  // a view taken when the fight started holds old positions
  const npc = livingCombatNpc(a, kind, id);
  if (npc === undefined || chebyshev(a.me.position, npc.position) > VENATOR_RANGE - drift(npc)) {
    return "bow";
  }
  const near = (other: CombatNpcView) =>
    !other.dying &&
    !ownHitsKill(a, other) &&
    !(other.kind === kind && other.id === id) &&
    chebyshev(other.position, npc.position) <= BOUNCE_RANGE - drift(npc) - drift(other);
  return a.game.combatNpcs.some(near) ? "venator" : "bow";
}
