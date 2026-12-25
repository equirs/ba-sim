import type { CombatNpcView, AttackerApi } from "../../core/api";
import { chebyshev } from "../../core/tile";
import { damageInFlight, lastPenanceLeft, livingCombatNpc, ownHitsKill } from "../penance/combat-npcs";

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

/**
 * Returns the dark bow for the last fighter or ranger left, as a finisher, else the bow {@link bowFor} picks, so the
 * bows clean up the rest.
 *
 * @category Weapons and gear
 */
export function finishingBow(a: AttackerApi, npc: CombatNpcView): "venator" | "bow" | "dark-bow" {
  return lastPenanceLeft(a) ? "dark-bow" : bowFor(a, npc);
}

// the hitpoints left that the dark bow's two arrows likely finish, and one arrow of a faster bow likely doesn't
const FINISH_FROM = 21;
const FINISH_UP_TO = 45;
// an npc this close to the player gets shot next, which the dark bow's long cooldown would hold up
const SHOT_NEXT_RANGE = 12;

/**
 * Returns the bow for leftovers. Besides the last one left, the dark bow finishes one it likely kills with no other
 * nearby, once all have spawned.
 *
 * @category Weapons and gear
 */
export function cleanUpBow(a: AttackerApi, npc: CombatNpcView): "venator" | "bow" | "dark-bow" {
  const left = npc.hitpoints - damageInFlight(a, npc);
  const finishes = a.game.combatNpcsToSpawn === 0 && left >= FINISH_FROM && left <= FINISH_UP_TO;
  return finishes && !othersNearby(a, npc) ? "dark-bow" : finishingBow(a, npc);
}

function othersNearby(a: AttackerApi, { sighting }: CombatNpcView): boolean {
  return a.game.combatNpcs.some(
    (other) =>
      other.sighting !== sighting &&
      !other.dying &&
      !ownHitsKill(a, other) &&
      chebyshev(a.me.position, other.position) <= SHOT_NEXT_RANGE,
  );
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
