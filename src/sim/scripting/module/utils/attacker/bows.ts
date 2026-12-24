import type { CombatNpcView, AttackerApi, WeaponKind } from "../../core/api";
import { chebyshev } from "../../core/tile";

// the bows that fight on 3 ticks on Rapid first, then the scorching bow's 4
const FIGHTING_BOWS: readonly WeaponKind[] = ["3rd-age-bow", "magic-shortbow-i", "scorching-bow"];
// a tag is one attack, so the scorching bow's range counts and its speed doesn't
const TAGGING_BOWS: readonly WeaponKind[] = ["scorching-bow", "3rd-age-bow", "magic-shortbow-i"];
// on Rapid, which the presets fight in
const RANGES: Readonly<Partial<Record<WeaponKind, number>>> = {
  "3rd-age-bow": 9,
  "magic-shortbow-i": 7,
  "scorching-bow": 10,
  "venator-bow": 6,
  "dark-bow": 10,
  "toxic-blowpipe": 5,
};

/** Returns the weapon's attack range in tiles: 1 for claws and other melee weapons. */
export function rangeOf(weapon: WeaponKind | null): number {
  return (weapon === null ? undefined : RANGES[weapon]) ?? 1;
}

/** Returns the bow the player fights with: the first they hold of the 3rd age bow, the msb and the scorching bow. */
export function fightingBow(a: AttackerApi): WeaponKind {
  return firstHeld(a, FIGHTING_BOWS);
}

/** Returns the bow the player tags with: the scorching bow if they hold it, else the bow they fight with. */
export function taggingBow(a: AttackerApi): WeaponKind {
  return firstHeld(a, TAGGING_BOWS);
}

/**
 * Returns whether the first shot at the npc goes out with the tagging bow: nobody has hit it, and it's beyond the
 * fighting bow's range but in the tagging bow's, which tags it sooner.
 *
 * @category Weapons and gear
 */
export function tagsFirst(a: AttackerApi, npc: CombatNpcView): boolean {
  const fighting = rangeOf(fightingBow(a));
  const distance = chebyshev(a.me.position, npc.position);
  return npc.hitsplats.length === 0 && distance > fighting && rangeOf(taggingBow(a)) > fighting;
}

function firstHeld(a: AttackerApi, bows: readonly WeaponKind[]): WeaponKind {
  return bows.find((bow) => a.me.weapon === bow || a.me.count(bow) > 0) ?? bows[0]!;
}
