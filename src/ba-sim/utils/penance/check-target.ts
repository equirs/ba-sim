import type { PlayerApi, ScriptSteps, Tile } from "../../core/api";
import { angleToward, chebyshev, sameTile, tile } from "../../core/tile";
import { eachTick } from "../basics/each-tick";
import { followsMe } from "./healer-targets";
import { isTargetSure, possibleTargets, watchFacings } from "./target-guesses";
import { angleApart, FACING_ERROR, type TargetGuess, type TargetingNpc } from "./target-suspects";

/**
 * Runs the `steps` while watching which way the npcs in view face each tick. {@link likelyTarget} and the other target
 * helpers are most accurate this way.
 *
 * @example
 * ```ts
 * yield* watchTargets(d, d.walkTo(tile(30, 30)));
 * ```
 *
 * @category Npc targets
 */
export function watchTargets<T>(p: PlayerApi, steps: ScriptSteps<T>): ScriptSteps<T> {
  return eachTick(() => void watchFacings(p), steps);
}

// a step can fail to settle it, e.g. if a teammate moves the same way
const MOST_STEPS = 3;

/**
 * Makes sure whether the npc follows the player, and returns whether it does. If it could be on someone else or just
 * wandering this way, the player steps aside, up to 3 times, to see if it turns with them. This takes no ticks when
 * it's already clear. `accept` filters the tiles to step on, e.g. to stay out of the healer spawn's sight.
 *
 * @example
 * ```ts
 * const healer = d.game.healer(3);
 * if (healer !== undefined && (yield* checkFollowsMe(d, healer))) {
 *   yield* d.walkTo(tile(45, 30));
 * }
 * ```
 *
 * @category Npc targets
 */
export function* checkFollowsMe(
  p: PlayerApi,
  npc: TargetingNpc,
  accept: (at: Tile) => boolean = () => true,
): ScriptSteps<boolean> {
  const now = () => inView(p, npc);
  for (let i = 0; i < MOST_STEPS; i++) {
    const seen = now();
    const suspects = seen === undefined ? [] : possibleTargets(p, seen);
    if (seen === undefined || !suspects.some((each) => isMe(p, each)) || isTargetSure(p, seen)) {
      break;
    }
    const aside = tileAside(p, seen, suspects, accept);
    if (aside === null) {
      break;
    }
    yield* p.startWalking(aside);
  }
  const seen = now();
  return seen !== undefined && followsMe(p, seen);
}

function inView(p: PlayerApi, npc: TargetingNpc): TargetingNpc | undefined {
  return "kind" in npc
    ? p.game.combatNpcs.find(({ kind, sighting }) => kind === npc.kind && sighting === npc.sighting)
    : p.game.healers.find(({ sighting }) => sighting === npc.sighting);
}

function isMe(p: PlayerApi, target: TargetGuess): boolean {
  return target.kind === "player" && target.slot === p.me.slot;
}

// The tile the player can reach in a tick that sets them apart most from the way the npc faces and from everyone else it
// could be facing, as the npc would see it. Null if none does.
function tileAside(
  p: PlayerApi,
  npc: TargetingNpc,
  suspects: readonly TargetGuess[],
  accept: (at: Tile) => boolean,
): Tile | null {
  const others = suspects.filter((each) => !isMe(p, each)).map(({ position }) => position);
  const apart = (at: Tile) => {
    const angle = angleToward(npc.position, at);
    const angles = [npc.facing, ...others.map((other) => angleToward(npc.position, other))];
    return Math.min(...angles.map((other) => angleApart(angle, other)));
  };
  const { x, y } = p.me.position;
  const around = [-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dy) => tile(x + dx, y + dy)));
  const tiles = around.filter(
    (at) =>
      p.game.isWalkable(at) &&
      accept(at) &&
      chebyshev(at, npc.position) > 0 &&
      sameTile(p.previewLandings(p.clicks.walk(at))[0] ?? p.me.position, at) &&
      apart(at) > FACING_ERROR,
  );
  return tiles.length === 0 ? null : tiles.reduce((best, at) => (apart(at) > apart(best) ? at : best));
}
