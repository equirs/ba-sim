import type { CombatNpcView, GameView, HealerView, Role, Slot, Tile } from "../../core/api";
import { angleToward, chebyshev, sameTile } from "../../core/tile";
import { SPAWN_INTERVAL_TICKS } from "../../mechanics";
import { nextSearchOn } from "./search-timing";

/**
 * A player or runner an npc may be targeting. The slot is the player's, and the id is the runner's spawn order.
 *
 * @category Npc targets
 */
export type TargetGuess =
  | { readonly kind: "player"; readonly slot: Slot; readonly role: Role; readonly position: Tile }
  | { readonly kind: "runner"; readonly id: number; readonly position: Tile };

/**
 * An npc that targets players: a healer, which also targets runners, or a fighter or ranger.
 *
 * @category Npc targets
 */
export type TargetingNpc = HealerView | CombatNpcView;

/**
 * How far off a player can judge an npc's angle, in degrees. Targets closer together than this look the same.
 *
 * @category Npc targets
 */
export const FACING_ERROR = 5;

/** What the player makes of an npc's target from the ticks they watched it. */
export interface Suspicion {
  readonly tick: number;
  readonly position: Tile;
  readonly facing: number;
  /** The tick of the spray before it, since a healer picks a new target after each one. */
  readonly sprayedOn: number | null;
  /** The tiles of everyone it could have targeted. */
  readonly known: readonly TargetGuess[];
  readonly suspects: readonly TargetGuess[];
  /** The way it faced when the first of the suspects matched. */
  readonly facedFirst: number;
}

/** What an npc could target, on the tiles the player saw or last saw them, and the teammates who are out of view now. */
export interface Pool {
  readonly known: readonly TargetGuess[];
  readonly hidden: readonly TargetGuess[];
}

const HALF_TURN = 180;

/** Returns how far apart two angles are, in degrees. */
export function angleApart(a: number, b: number): number {
  return HALF_TURN - Math.abs(HALF_TURN - (Math.abs(a - b) % (2 * HALF_TURN)));
}

/**
 * Returns whether the npc faces the tile, as far as a player can tell. One on the tile itself could be facing anything.
 *
 * @category Npc targets
 */
export function facesTile({ position, facing }: TargetingNpc, at: Tile): boolean {
  return sameTile(position, at) || angleApart(facing, angleToward(position, at)) <= FACING_ERROR;
}

/** The parts of the game that a guess reads besides the npc. */
type Sight = Pick<GameView, "tick" | "npcCanSee">;

/** Returns what the player makes of the npc's target this tick, given what they made of it before. */
export function suspect(
  game: Sight,
  npc: TargetingNpc,
  { known, hidden }: Pool,
  before: Suspicion | undefined,
): Suspicion {
  const { tick } = game;
  const { position, facing } = npc;
  const sprayedOn = "sprayed" in npc ? (npc.sprayed?.tick ?? null) : null;
  const last = before?.sprayedOn === sprayedOn ? before : undefined;
  const picks = hasPicked(npc, tick);
  const faced = picks ? known.filter((each) => facesTile(npc, each.position)) : [];
  const kept = faced.filter((each) => last?.suspects.some((other) => sameTarget(each, other)));
  const picked = kept.length > 0 ? kept : faced.filter((each) => couldPick(game, each, npc, last));
  const distance = (each: TargetGuess) => chebyshev(each.position, position);
  const nearest = [...picked].sort((a, b) => distance(a) - distance(b));
  return {
    tick,
    position,
    sprayedOn,
    facing,
    known,
    suspects: picks && nearest.length === 0 ? hiddenTargets(npc, hidden, last) : nearest,
    facedFirst: kept.length > 0 ? last!.facedFirst : facing,
  };
}

// an npc without a target faces one of the 8 ways it can step
const STEP_ANGLE = 45;

// The teammates out of view who the npc could be facing, if it faces a way that only one with a target does. They may
// have moved, so the ones last seen closest to that way go first. One that keeps heading the same way keeps its suspects.
function hiddenTargets(
  { position, facing }: TargetingNpc,
  hidden: readonly TargetGuess[],
  last: Suspicion | undefined,
): readonly TargetGuess[] {
  const sameWay = last !== undefined && angleApart(facing, last.facing) <= STEP_ANGLE / 2;
  const before = sameWay ? last.suspects.filter((each) => hidden.some((other) => sameTarget(each, other))) : [];
  if (before.length > 0 || !turnedToTarget({ position, facing }, last)) {
    return before;
  }
  const off = (each: TargetGuess) => angleApart(facing, angleToward(position, each.position));
  return [...hidden].sort((a, b) => off(a) - off(b));
}

// whether the npc has had the time to pick a target since it spawned or sprayed
function hasPicked(npc: TargetingNpc, tick: number): boolean {
  if (npc.dying) {
    return false;
  }
  if ("sprayed" in npc) {
    return !npc.zombie && tick >= nextSearchOn(npc);
  }
  // fighters and rangers pick one 10 ticks after they spawn, or as they're hit
  return tick >= npc.spawnedOn + SPAWN_INTERVAL_TICKS || npc.hitsplats.length > 0;
}

// Whether the npc turned a way that only one with a target faces. One that lost its target faces the same way until it
// moves.
function turnedToTarget({ position, facing }: Pick<TargetingNpc, "position" | "facing">, last?: Suspicion): boolean {
  const stood = last !== undefined && last.facing === facing && sameTile(last.position, position);
  return !stood && angleApart(facing, Math.round(facing / STEP_ANGLE) * STEP_ANGLE) > FACING_ERROR;
}

// Whether an npc that had no target on the last tick could have picked this one since, which takes sight of it, before
// or after they moved. One the player wasn't watching could have picked it any time.
function couldPick(game: Sight, target: TargetGuess, npc: TargetingNpc, last: Suspicion | undefined): boolean {
  if (last === undefined || last.tick < game.tick - 1 || turnedToTarget(npc, last)) {
    return true;
  }
  const earlier = last.known.find((each) => sameTarget(each, target))?.position ?? target.position;
  return [last.position, npc.position].some((from) =>
    [earlier, target.position].some((to) => game.npcCanSee(from, to)),
  );
}

function sameTarget(a: TargetGuess, b: TargetGuess): boolean {
  return a.kind === "player" ? b.kind === "player" && a.slot === b.slot : b.kind === "runner" && a.id === b.id;
}
