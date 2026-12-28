import type { HealerView, PlayerApi, Tile } from "../../core/api";
import { chebyshev, sameTile } from "../../core/tile";
import { penanceStep } from "../movement/moving";
import { luredTo } from "../penance/healer-targets";

/**
 * A tile the healer player waits and feeds from, and the lure tiles beside it where healers get fed.
 *
 * @category Last foods
 */
export interface Catch {
  /** Where the player waits. */
  readonly at: Tile;
  /** The tiles beside it that healers get lured to. */
  readonly lures: readonly Tile[];
}

// how many of a healer's steps to check for a lure tile on its way to the player it follows
const LANDING_LOOKAHEAD = 12;

/**
 * Returns the lure tile the healer is on, or will walk onto within its next steps toward the teammate it follows, or
 * null. A healer following the player doesn't count, since it comes to them instead.
 */
export function landingOf(p: PlayerApi, healer: HealerView, catches: readonly Catch[]): Tile | null {
  const lures = catches.flatMap(({ lures }) => lures);
  const lureAt = (at: Tile) => lures.find((lure) => sameTile(lure, at)) ?? null;
  const on = luredTo(p, healer);
  if (lureAt(healer.position) !== null || on === null || sameTile(on, p.me.position)) {
    return lureAt(healer.position);
  }
  let at = healer.position;
  for (let i = 0; i < LANDING_LOOKAHEAD; i++) {
    const next = penanceStep(p, at, on);
    if (sameTile(next, at)) {
      return null;
    }
    if (lureAt(next) !== null) {
      return next;
    }
    at = next;
  }
  return null;
}

/**
 * Returns whether the healer is on its way to a lure tile but not there yet. One beside the player already counts as
 * caught, since a player on a catch tile blocks a healer walking south to it.
 */
export function landing(p: PlayerApi, healer: HealerView, catches: readonly Catch[]): boolean {
  const lure = landingOf(p, healer, catches);
  return lure !== null && !sameTile(lure, healer.position) && chebyshev(healer.position, p.me.position) > 1;
}

/** Returns the catch beside the most lure tiles that the healers are heading for. Ties go to the player's own. */
export function catchFor(p: PlayerApi, catches: readonly Catch[], healers: readonly HealerView[]): Tile {
  const lures = healers.flatMap((healer) => landingOf(p, healer, catches) ?? []);
  const score = ({ at, lures: beside }: Catch) =>
    lures.filter((lure) => beside.some((each) => sameTile(each, lure))).length * 2 +
    (sameTile(at, p.me.position) ? 1 : 0);
  return [...catches].sort((a, b) => score(b) - score(a))[0]!.at;
}
