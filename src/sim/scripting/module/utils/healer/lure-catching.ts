import type { HealerView, PlayerApi, Tile } from "../../core/api";
import { chebyshev, sameTile } from "../../core/tile";
import { penanceStep } from "../movement/moving";

/**
 * A tile the healer player waits and feeds from, and the lure tiles beside it that it feeds healers on.
 *
 * @category Last foods
 */
export interface Catch {
  readonly at: Tile;
  readonly lures: readonly Tile[];
}

// how many of a healer's steps toward the player it follows are checked for a lure tile
const LANDING_LOOKAHEAD = 12;

/**
 * Returns the lure tile the healer stands on, or walks onto within its next steps toward the teammate it follows, or
 * null. One following the player itself comes to the player instead.
 */
export function landingOf(p: PlayerApi, healer: HealerView, catches: readonly Catch[]): Tile | null {
  const lures = catches.flatMap(({ lures }) => lures);
  const lureAt = (at: Tile) => lures.find((lure) => sameTile(lure, at)) ?? null;
  const { target } = healer;
  if (lureAt(healer.position) !== null || target?.kind !== "player" || sameTile(target.position, p.me.position)) {
    return lureAt(healer.position);
  }
  let at = healer.position;
  for (let i = 0; i < LANDING_LOOKAHEAD; i++) {
    const next = penanceStep(p, at, target.position);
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
 * Returns whether the healer is on its way to a lure tile, not yet on it. One beside the player counts as caught, as
 * the player on a catch tile body blocks a healer coming down the column.
 */
export function landing(p: PlayerApi, healer: HealerView, catches: readonly Catch[]): boolean {
  const lure = landingOf(p, healer, catches);
  return lure !== null && !sameTile(lure, healer.position) && chebyshev(healer.position, p.me.position) > 1;
}

/** Returns the catch beside the most of the healers' lure tiles, the player's own on a tie. */
export function catchFor(p: PlayerApi, catches: readonly Catch[], healers: readonly HealerView[]): Tile {
  const lures = healers.flatMap((healer) => landingOf(p, healer, catches) ?? []);
  const score = ({ at, lures: beside }: Catch) =>
    lures.filter((lure) => beside.some((each) => sameTile(each, lure))).length * 2 +
    (sameTile(at, p.me.position) ? 1 : 0);
  return [...catches].sort((a, b) => score(b) - score(a))[0]!.at;
}
