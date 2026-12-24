import type { PlayerApi, ScriptSteps, Tile } from "../../core/api";
import { chebyshev, sameTile, tile } from "../../core/tile";
import { penanceStep } from "../movement/moving";
import { followsMe, luredOnto } from "../penance/healer-targets";
import { launcherTarget, type RedPlan } from "./cannon-cues";

/** Where a shooter stands for the east launcher. */
export const EAST_LAUNCHER_STAND = tile(40, 33);
const EAST_LAUNCHER = tile(40, 34);
const WEST_OF_STAND = tile(EAST_LAUNCHER_STAND.x - 1, EAST_LAUNCHER_STAND.y);
// an rp lured from the north onto the shooter west of the stand stops in this zone, by the platform's north wall
const WEST_WALL_ZONE = tile(39, 36);
// where healers lured from the north onto the stand stack
const STACK = tile(40, 36);
const ZONE_SIZE = 8;
// enough steps to cross the healer side of the arena
const STEPS_TO_STOP = 20;
const RED_DAMAGE = 3;

const inZoneOf = (at: Tile, of: Tile) =>
  Math.floor(at.x / ZONE_SIZE) === Math.floor(of.x / ZONE_SIZE) &&
  Math.floor(at.y / ZONE_SIZE) === Math.floor(of.y / ZONE_SIZE);
const inWestWallZone = (at: Tile) => inZoneOf(at, WEST_WALL_ZONE);
const livingHealerOf = (p: PlayerApi, id: number) => p.game.healers.find((h) => h.id === id && !h.dying);

/**
 * Walks to the east launcher's stand. An rp lured from the north stacks with the saved healer on (40,36), where the one
 * first into that zone takes the reds' direct hits. So with such an rp, the shooter waits 1 west of the stand until the
 * rp is in the zone of (39,36) and the saved healer in the stack's, so the rp comes back into it last. It doesn't work
 * with the saved healer lured onto the shooter too, so then the shooter goes straight to the stand.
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
  // an rp may take the shooter on the way
  while (!sameTile(p.me.position, EAST_LAUNCHER_STAND) && (northRps().length === 0 || savedOnMe())) {
    const heading = p.me.destination !== null && sameTile(p.me.destination, EAST_LAUNCHER_STAND);
    yield* heading ? p.wait() : p.send(p.clicks.walk(EAST_LAUNCHER_STAND));
  }
  const rps = northRps();
  if (rps.length > 0 && !sameTile(p.me.position, EAST_LAUNCHER_STAND)) {
    yield* p.walkTo(WEST_OF_STAND);
    p.note("waiting out an rp west of the launcher");
    // a follower's destination catches up with a standing shooter a tick later
    yield* p.wait();
    const settled = () => rps.every((h) => gone(p, h.id) || inWestWallZone(livingHealerOf(p, h.id)!.position));
    const savedInStack = () => inZoneOf(livingHealerOf(p, savedFor)?.position ?? WEST_WALL_ZONE, STACK);
    yield* p.waitUntil(() => cue() || savedOnMe() || (settled() && savedInStack()), Infinity);
  }
  yield* p.walkTo(EAST_LAUNCHER_STAND);
}

/** The healers a shooter saw a red fly at. */
export type RedTargets = ReturnType<typeof redTargets>;

/** The healers a red flew at, as a shooter sees them, for {@link holdsForRezonedRp}. */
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
 * Returns whether a shooter on the stand holds its red while a teammate waits out an rp west of it, which the launcher
 * would hit. An 18s or 24s rp gets one direct red first, and any other waits for the saved healer.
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

// whether the rp died or went for another target
function gone(p: PlayerApi, id: number): boolean {
  const rp = livingHealerOf(p, id);
  return rp === undefined || chebyshev(rp.destination, p.me.position) > 1;
}
