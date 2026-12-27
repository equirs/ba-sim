import type { HealerView, PlayerApi, RunnerView, StallName, Tile } from "../../core/api";
import { chebyshev } from "../../core/tile";
import { EAST_LAUNCHER, WEST_LAUNCHER } from "../../tiles";
import { healersOutOfView, unseenHealersDie } from "./wave-end";
import { expectedDeath, leftoverAim, leftoversInRange } from "../cannon/leftover-penance";
import { RED_DAMAGE, STALL_TICKS } from "../../mechanics";
import { SHOT_INTERVAL } from "./stall-forcing";

const AT_LAUNCHER = 1;
// how many ticks sooner a stall has to end the wave to be worth it
const SAVES_TICKS = 20;

// from the shortest, which fits one volley, with one more volley for each after it
const STALLS: readonly StallName[] = ["shrink", "ranging-cape", "strength-cape", "woodcutting-cape"];

/**
 * Returns the main's stall for shooting the loaded reds at leftover healers and runners, or null if a stall wouldn't
 * help. A stall holds the egg count, so every shooter can fire the same red. This picks the shortest one that kills
 * them all, e.g. a shrink or ranged cape for one leftover, or a strength or woodcutting cape for several.
 */
export function leftoverStall(p: PlayerApi, launcher: Tile): StallName | null {
  const left = leftoversInRange(p, launcher);
  const shooters = shootersAt(p, launcher);
  const spawnsLeft = p.game.runnersToSpawn + p.game.healersToSpawn;
  if (
    leftoverAim(p, launcher) === null ||
    p.game.eggsLoaded("red") === 0 ||
    shooters === 0 ||
    spawnsLeft > 0 ||
    !allInRange(p, left.length)
  ) {
    return null;
  }
  const hitpoints = left.reduce((sum, penance) => sum + penance.hitpoints, 0);
  const kills = (name: StallName) => shooters * RED_DAMAGE * Math.ceil(STALL_TICKS[name] / SHOT_INTERVAL) >= hitpoints;
  const stall = STALLS.find(kills);
  // the wave can't end before the stall does, and the healer player's food can kill sooner than the current poison
  const short = p.game.eggsLoaded("red") * RED_DAMAGE < hitpoints;
  const pays =
    short && stall !== undefined && p.game.tick + STALL_TICKS[stall] + SAVES_TICKS < lastDeathWithoutStall(p, left);
  return pays ? stall : null;
}

// stalling for the ones in range only delays the wave's end while another is alive elsewhere
function allInRange(p: PlayerApi, inRange: number): boolean {
  const alive = ({ dying }: { dying: boolean }) => !dying;
  const unseen = healersOutOfView(p) && !unseenHealersDie(p, p.game.tick);
  return !unseen && p.game.healers.filter(alive).length + p.game.runners.filter(alive).length === inRange;
}

/** Returns the stall to use for the launcher that teammates are shooting from, if the main has the item for it. */
export function mainsLeftoverStall(m: PlayerApi): StallName | null {
  const launcher = [EAST_LAUNCHER, WEST_LAUNCHER].find((at) => shootersAt(m, at) > 0);
  const stall = launcher === undefined ? null : leftoverStall(m, launcher);
  return stall !== null && m.me.canStall(stall) ? stall : null;
}

// when the last leftover dies if each loaded red is fired once, all at the one that poison kills last
function lastDeathWithoutStall(p: PlayerApi, left: readonly (HealerView | RunnerView)[]): number {
  const reds = p.game.eggsLoaded("red") * RED_DAMAGE;
  const deaths = left.map((penance) => ({ penance, death: expectedDeath(p, penance) }));
  const [last, next] = deaths.sort((a, b) => b.death - a.death);
  return last === undefined ? p.game.tick : Math.max(expectedDeath(p, last.penance, reds), next?.death ?? 0);
}

function shootersAt({ game }: PlayerApi, launcher: Tile): number {
  return (["collector", "attacker", "defender"] as const)
    .flatMap((role) => game.players(role))
    .filter(({ seenOn, position }) => seenOn === game.tick && chebyshev(position, launcher) <= AT_LAUNCHER).length;
}
