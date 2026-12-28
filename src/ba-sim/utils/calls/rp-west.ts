import type { Command, HealerView, PlayerApi, ScriptSteps, Tile } from "../../core/api";
import { chebyshev, sameTile, tile } from "../../core/tile";
import { EAST_LAUNCHER } from "../../tiles";
import { penanceStep } from "../movement/moving";
import { dodged, moves, newDodge, type AvoidedTiles, type Dodge } from "../movement/rp-dodge";
import { followsMe, luredTo } from "../penance/healer-targets";

/** What a west side player types once an rp healer sprays them out west, so the healer player comes for it. */
const RP_WEST = "rp w";

// an rp this close gets a step away before it can come beside the player and spray
const KEEP_AWAY = 3;
// how far a step away goes
const STEP_AWAY = 2;
// a follower that stops following this close sprayed the player
const SPRAYED_WITHIN = 2;

/**
 * Runs the west side player's steps, keeping a healer that follows them lured so it comes back to the cannon with them
 * for its rp. Walks go around it, and the player steps away once it comes within 3 tiles, even mid-fight, to the tile
 * it takes longest to reach, e.g. behind the west cannon. Neither leads over the tiles to `avoid`. Once one sprays them
 * anyway, the player calls "rp w".
 *
 * @category Rp calls
 */
export function* holdRpLures<T>(p: PlayerApi, steps: ScriptSteps<T>, avoid?: AvoidedTiles): ScriptSteps<T> {
  const hold: Hold = { following: new Set(), called: false, stepped: false, dodge: newDodge(avoid) };
  let next = steps.next();
  while (next.done !== true) {
    next = steps.next(yield holding(p, hold, next.value, rpFollower(p)));
  }
  // a detour or step away ends a walk early, which the steps take for an arrival, so the player finishes the walk
  while (hold.stepped && p.me.destination !== null) {
    yield [];
  }
  if (hold.stepped) {
    yield dodged(p, hold.dodge, hold.dodge.held, rpFollower(p));
  }
  while (hold.dodge.detour !== null || p.me.destination !== null) {
    yield dodged(p, hold.dodge, [], rpFollower(p));
  }
  return next.value;
}

interface Hold {
  following: ReadonlySet<number>;
  called: boolean;
  stepped: boolean;
  dodge: Dodge;
}

/**
 * Returns a healer that follows the player, lured onto them.
 *
 * @category Rp calls
 */
export function rpFollower(p: PlayerApi): HealerView | undefined {
  return p.game.healers.find((healer) => !healer.dying && followsMe(p, healer));
}

function callOnSpray(p: PlayerApi, hold: Hold): void {
  if (!hold.called && sprayed(p, hold.following)) {
    hold.called = true;
    p.chat(RP_WEST);
    p.note("called rp w");
  }
}

// the commands sent in place of the steps' ones this tick
function holding(p: PlayerApi, hold: Hold, sent: readonly Command[], rp: HealerView | undefined): readonly Command[] {
  if (sent.some(moves)) {
    hold.dodge.held = sent.filter(moves);
    hold.dodge.detour = null;
  }
  callOnSpray(p, hold);
  hold.following = new Set(rp === undefined ? [] : [rp.id]);
  // one tile further off, a shot still goes out before the healer is beside the player
  const keepAway = hold.dodge.held.some(({ type }) => type === "interact") ? KEEP_AWAY - 1 : KEEP_AWAY;
  const close = rp !== undefined && chebyshev(rp.position, p.me.position) <= keepAway;
  const away = close ? stepAway(p, rp, hold.dodge.avoid) : null;
  if (away !== null) {
    hold.stepped = true;
    return [...sent.filter((command) => !moves(command)), p.clicks.walk(away)];
  }
  if (hold.stepped && p.me.destination === null) {
    // the walk or fight goes on from the tile stepped to, e.g. a dark bow on the 48s fighter
    hold.stepped = false;
    return dodged(p, hold.dodge, hold.dodge.held, rp);
  }
  return dodged(p, hold.dodge, sent, rp);
}

// whether a healer that followed the player stopped beside them, which a spray does
function sprayed(p: PlayerApi, following: ReadonlySet<number>): boolean {
  return p.game.healers.some(
    (healer) =>
      following.has(healer.id) &&
      luredTo(p, healer) === null &&
      chebyshev(healer.position, p.me.position) <= SPRAYED_WITHIN,
  );
}

// how many of the healer's steps the step away looks ahead
const HEALER_STEPS = 4;

// The tile within a run's tick the healer is furthest from after its next steps toward it, e.g. with the west cannon
// between them, nearest the east launcher among equals. Null if none is further than the healer is now.
function stepAway(p: PlayerApi, healer: HealerView, avoid: AvoidedTiles): Tile | null {
  const { x, y } = p.me.position;
  const gap = (at: Tile) => {
    let from = healer.position;
    for (let i = 0; i < HEALER_STEPS; i++) {
      from = penanceStep(p, from, at);
    }
    return chebyshev(from, at);
  };
  const reaches = (at: Tile) => {
    const [landing] = p.previewLandings(p.clicks.walk(at));
    return landing !== undefined && sameTile(landing, at);
  };
  const candidates: { at: Tile; gap: number }[] = [];
  for (let dx = -STEP_AWAY; dx <= STEP_AWAY; dx++) {
    for (let dy = -STEP_AWAY; dy <= STEP_AWAY; dy++) {
      const at = tile(x + dx, y + dy);
      if (p.game.isWalkable(at) && !avoid(at) && !sameTile(at, p.me.position)) {
        candidates.push({ at, gap: gap(at) });
      }
    }
  }
  const now = gap(p.me.position);
  return (
    candidates
      .filter(({ gap }) => gap > now)
      .sort((a, b) => b.gap - a.gap || chebyshev(a.at, EAST_LAUNCHER) - chebyshev(b.at, EAST_LAUNCHER))
      .find(({ at }) => reaches(at))?.at ?? null
  );
}
