import type { CombatNpcView, AttackerApi } from "../../core/api";
import { chebyshev } from "../../core/tile";
import { lastPenanceLeft, livingCombatNpc, ownHitsKill } from "../penance/combat-npcs";

// how far the venator bow's arrows bounce from the npc they hit
const BOUNCE_RANGE = 2;
const VENATOR_RANGE = 6;

// the tiles a walking npc may cover before the shot, which goes off a tick after the choice
const drift = ({ moving }: CombatNpcView) => (moving ? 1 : 0);

/**
 * Returns the venator bow when the npc is in its range and another fighter or ranger will still be close enough for its
 * bounces when the shot goes off, else the bow. Leaves a tile of margin for each npc walking, and skips npcs the
 * player's own hits in flight will kill.
 *
 * @category Weapons and gear
 */
export function bowFor(a: AttackerApi, npc: CombatNpcView): "venator" | "bow" {
  return bouncesTo(a, npc).length > 0 ? "venator" : "bow";
}

// The hitpoints the dark bow's two arrows usually finish, and a single arrow often doesn't. Its long cooldown holds up
// the fight otherwise.
const FINISH_FROM = 11;
const FINISH_UP_TO = 35;

/**
 * Returns the dark bow as a finisher, for the last fighter or ranger left or one its two arrows likely kill, else the
 * bow {@link bowFor} picks.
 *
 * @category Weapons and gear
 */
export function finishingBow(a: AttackerApi, npc: CombatNpcView): "venator" | "bow" | "dark-bow" {
  const { hitpoints } = livingCombatNpc(a, npc.kind, npc.id) ?? npc;
  const finishes = hitpoints >= FINISH_FROM && hitpoints <= FINISH_UP_TO;
  return finishes || lastPenanceLeft(a) ? "dark-bow" : bowFor(a, npc);
}

// the other npcs a venator shot at the npc bounces to, or none when it's out of the venator bow's range
function bouncesTo(a: AttackerApi, { kind, id }: CombatNpcView): CombatNpcView[] {
  // a view taken when the fight started holds old positions
  const npc = livingCombatNpc(a, kind, id);
  if (npc === undefined || chebyshev(a.me.position, npc.position) > VENATOR_RANGE - drift(npc)) {
    return [];
  }
  return a.game.combatNpcs.filter(
    (other) =>
      !other.dying &&
      !ownHitsKill(a, other) &&
      !(other.kind === kind && other.id === id) &&
      chebyshev(other.position, npc.position) <= BOUNCE_RANGE - drift(npc) - drift(other),
  );
}

/**
 * Returns the npc to aim a venator shot at instead of the npc. It has the most hitpoints among the npc and those the
 * shot would bounce to, since a second bounce can come back to the first target. Returns the npc itself when the
 * venator bow isn't the pick.
 */
export function venatorTarget(
  a: AttackerApi,
  npc: CombatNpcView,
  allowed: (other: CombatNpcView) => boolean = () => true,
): CombatNpcView {
  const aims = [npc, ...bouncesTo(a, npc).filter((other) => allowed(other) && bouncesTo(a, other).length > 0)];
  return aims.length === 1 ? npc : aims.reduce((most, other) => (other.hitpoints > most.hitpoints ? other : most));
}
