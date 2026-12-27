import type { PlayerApi, ScriptSteps, Tile } from "../../core/api";
import { chebyshev, sameTile, tile } from "../../core/tile";
import { penanceStep } from "../movement/moving";
import { followsMe, luredOnto } from "../penance/healer-targets";
import type { RedPlan } from "./cannon-cues";
import { launcherTarget } from "./launcher-target";
import { EAST_CANNON, EAST_LAUNCHER } from "../../tiles";
import { RED_DAMAGE, ZONE_SIZE } from "../../mechanics";

const WEST_OF_STAND = tile(EAST_CANNON.x - 1, EAST_CANNON.y);
// an rp lured from the north onto the shooter west of the stand stops in this zone, by the platform's north wall
const WEST_WALL_ZONE = tile(39, 36);
// where healers lured from the north onto the stand stack
const STACK = tile(40, 36);
// enough steps to cross the healer side of the arena
const STEPS_TO_STOP = 20;

const inZoneOf = (at: Tile, of: Tile) =>
  Math.floor(at.x / ZONE_SIZE) === Math.floor(of.x / ZONE_SIZE) &&
  Math.floor(at.y / ZONE_SIZE) === Math.floor(of.y / ZONE_SIZE);
const inWestWallZone = (at: Tile) => inZoneOf(at, WEST_WALL_ZONE);
const livingHealerOf = (p: PlayerApi, id: number) => p.game.healers.find((h) => h.id === id && !h.dying);

/**
 * Walks to the east launcher's stand. An rp lured from the north stacks with the saved healer on (40,36), where reds
 * directly hit whichever entered that zone first. To put the saved healer first, the shooter waits 1 west of the stand
 * until the rp is in the zone of (39,36) and the saved healer is in the stack's. The rp then enters the stack's zone
 * last. This doesn't work if the saved healer also follows the shooter, who then goes straight to the stand.
 *
 * @category Shooting
 */
export function* toEastLauncher(p: PlayerApi, { savedFor, cue }: RedPlan): ScriptSteps {
  const savedOnMe = () => {
    const saved = livingHealerOf(p, savedFor);
    return saved !== undefined && followsMe(p, saved);
  };
  const northRps = () =>
    p.game.healers.filter(
      (h) => !h.dying && h.id !== savedFor && followsMe(p, h) && inWestWallZone(stopTile(p, h.position)),
    );
  // an rp may start following the shooter on the way
  while (!sameTile(p.me.position, EAST_CANNON) && (northRps().length === 0 || savedOnMe())) {
    const heading = p.me.destination !== null && sameTile(p.me.destination, EAST_CANNON);
    yield* heading ? p.wait() : p.startWalking(EAST_CANNON);
  }
  const rps = northRps();
  if (rps.length > 0 && !sameTile(p.me.position, EAST_CANNON)) {
    yield* p.walkTo(WEST_OF_STAND);
    p.note("waiting out an rp west of the launcher");
    // a follower's destination catches up with a standing shooter a tick later
    yield* p.wait();
    const settled = () => rps.every((h) => gone(p, h.id) || inWestWallZone(livingHealerOf(p, h.id)!.position));
    const savedInStack = () => inZoneOf(livingHealerOf(p, savedFor)?.position ?? WEST_WALL_ZONE, STACK);
    yield* p.waitUntil(() => cue() || savedOnMe() || (settled() && savedInStack()), Infinity);
  }
  yield* p.walkTo(EAST_CANNON);
}

/** The healers a shooter saw a red fly at. */
export type RedTargets = ReturnType<typeof redTargets>;

/** Returns a tracker of the healers a red flew at, as a shooter sees them, for {@link holdsForRezonedRp}. */
export function redTargets(): { readonly see: (p: PlayerApi) => void; readonly hit: (id: number) => boolean } {
  const hit = new Set<number>();
  return {
    see: (p) =>
      p.game.healers
        .filter(({ eggHits }) => eggHits.some(({ damage }) => damage === RED_DAMAGE))
        .forEach(({ id }) => hit.add(id)),
    hit: (id) => hit.has(id),
  };
}

/**
 * Returns whether a shooter on the stand should hold its red while a teammate waits out an rp to the west, which the
 * launcher would hit. An rp that spare reds can go to, e.g. an 18s or 24s, gets one direct red first. Any other waits
 * for the saved healer.
 */
export function holdsForRezonedRp(p: PlayerApi, { savedFor, spareAt }: RedPlan, seen: RedTargets): boolean {
  seen.see(p);
  const shooters = (["attacker", "collector", "defender"] as const).flatMap((role) => p.game.players(role));
  const waiting = shooters.some(({ position }) => sameTile(position, WEST_OF_STAND));
  const target = launcherTarget(p, EAST_LAUNCHER);
  if (!waiting || target === undefined || target.id === savedFor || !luredOnto(target, WEST_OF_STAND)) {
    return false;
  }
  return !spareAt.includes(target.id) || seen.hit(target.id);
}

// the tile a healer lured onto the shooter west of the stand stops on, e.g. by the platform's north wall
function stopTile(p: PlayerApi, from: Tile): Tile {
  let at = from;
  for (let i = 0; i < STEPS_TO_STOP; i++) {
    const next = penanceStep(p, at, WEST_OF_STAND);
    if (sameTile(next, at) || sameTile(next, WEST_OF_STAND)) {
      break;
    }
    at = next;
  }
  return at;
}

// whether the rp died or switched targets
function gone(p: PlayerApi, id: number): boolean {
  const rp = livingHealerOf(p, id);
  return rp === undefined || chebyshev(rp.destination, p.me.position) > 1;
}
