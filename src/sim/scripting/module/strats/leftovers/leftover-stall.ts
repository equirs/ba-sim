import type { HealerView, PlayerApi, RunnerView, StallName, Tile } from "../../core/api";
import { chebyshev } from "../../core/tile";
import { EAST_LAUNCHER, WEST_LAUNCHER } from "../../tiles";
import { healersOutOfView, unseenHealersDie } from "../penance/wave-end";
import { expectedDeath, leftoverAim, leftoversInRange } from "./leftover-penance";

const RED_DAMAGE = 3;
// a shooter's gap between shots, from the egg's flight and a tick to click again
const SHOT_INTERVAL = 6;
const AT_LAUNCHER = 1;
// how much sooner a stall has to end the wave to be worth it
const SAVES_TICKS = 20;

interface LeftoverStall {
  readonly name: StallName;
  readonly ticks: number;
}

// from the shortest: one volley, then one more each
const STALLS: readonly LeftoverStall[] = [
  { name: "shrink", ticks: 3 },
  { name: "ranged-cape", ticks: 9 },
  { name: "strength-cape", ticks: 15 },
  { name: "woodcutting-cape", ticks: 20 },
];

/**
 * Returns the main's stall for the reds loaded at leftover healers and runners, or null when the reds do as well without
 * one. A stall holds the egg count, so every shooter can fire the same red. It takes the shortest that kills them: a shrink
 * or ranged cape for one, and up to a strength or woodcutting cape for several (user).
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
  const kills = ({ ticks }: LeftoverStall) => shooters * RED_DAMAGE * Math.ceil(ticks / SHOT_INTERVAL) >= hitpoints;
  const stall = STALLS.find(kills);
  // the wave can't end before the stall does, and the healer player's food can beat the poison to the kill
  const short = p.game.eggsLoaded("red") * RED_DAMAGE < hitpoints;
  const pays = short && stall !== undefined && p.game.tick + stall.ticks + SAVES_TICKS < lastDeathWithoutStall(p, left);
  return pays ? stall.name : null;
}

// a stall for the ones in range only delays the end while another lives elsewhere
function allInRange(p: PlayerApi, inRange: number): boolean {
  const alive = ({ dying }: { dying: boolean }) => !dying;
  const unseen = healersOutOfView(p) && !unseenHealersDie(p, p.game.tick);
  return !unseen && p.game.healers.filter(alive).length + p.game.runners.filter(alive).length === inRange;
}

/** Returns the stall for the launcher teammates shoot from, if the main has what it needs. */
export function mainsLeftoverStall(m: PlayerApi): StallName | null {
  const launcher = [EAST_LAUNCHER, WEST_LAUNCHER].find((at) => shootersAt(m, at) > 0);
  const stall = launcher === undefined ? null : leftoverStall(m, launcher);
  return stall !== null && m.me.canStall(stall) ? stall : null;
}

// the last leftover's death with each red loaded shot once, all at the one poison kills last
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
