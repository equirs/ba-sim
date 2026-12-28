import type { GameView, PlayerApi, Slot, TeammateView } from "../../core/api";
import { sameTile } from "../../core/tile";
import { searchesFor } from "./search-timing";
import {
  angleApart,
  FACING_ERROR,
  suspect,
  type Pool,
  type Suspicion,
  type TargetGuess,
  type TargetingNpc,
} from "./target-suspects";

/** The parts of the player API that show who penance could be facing. */
export interface FacingWatcher {
  readonly me: { readonly slot: Slot };
  readonly game: Pick<GameView, "tick" | "healers" | "combatNpcs" | "runners" | "players" | "npcCanSee">;
}

interface Memory {
  tick: number;
  readonly suspicions: Map<string, Suspicion>;
}

const memories = new WeakMap<FacingWatcher, Memory>();

const ROLES = ["defender", "attacker", "healer", "collector"] as const;

/**
 * Returns everyone the npc may be targeting, nearest first. That's whoever it faces, less those it stopped facing while
 * the player watched. If it seems to have a target but faces no one the player can see, that's the teammates out of
 * view. Only healers target runners, and only after spraying a player.
 *
 * It remembers what it saw on the ticks a script used any of these helpers. Run a script's steps with
 * {@link watchTargets} to use every tick.
 *
 * @example
 * ```ts
 * const healer = d.game.healer(3);
 * if (healer !== undefined && possibleTargets(d, healer).length > 1) {
 *   d.note("can't tell who it's on");
 * }
 * ```
 *
 * @category Npc targets
 */
export function possibleTargets(p: PlayerApi, npc: TargetingNpc): readonly TargetGuess[] {
  return suspicionOf(p, npc)?.suspects ?? [];
}

/**
 * Returns the npc's likeliest target from the way it faces, or null if it doesn't seem to have one. This can be wrong
 * while two players line up, or when an npc wanders toward one. See {@link checkFollowsMe} to make sure.
 *
 * @example
 * ```ts
 * const healer = d.game.healer(3);
 * const target = healer === undefined ? null : likelyTarget(d, healer);
 * if (target?.kind === "player" && target.role === "collector") {
 *   d.note("it's on the coll");
 * }
 * ```
 *
 * @category Npc targets
 */
export function likelyTarget(p: PlayerApi, npc: TargetingNpc): TargetGuess | null {
  return possibleTargets(p, npc)[0] ?? null;
}

/**
 * Returns whether the player can be sure of the {@link likelyTarget}: no one else fits, and the npc turned to keep
 * facing it as they moved.
 *
 * @category Npc targets
 */
export function isTargetSure(p: PlayerApi, npc: TargetingNpc): boolean {
  const suspicion = suspicionOf(p, npc);
  if (suspicion === undefined || suspicion.suspects.length === 0) {
    return false;
  }
  const [first, ...others] = suspicion.suspects;
  const alone = others.every(({ position }) => sameTile(position, first!.position));
  return alone && angleApart(npc.facing, suspicion.facedFirst) > FACING_ERROR;
}

/** Takes in the way every npc in view faces this tick. */
export function watchFacings(p: FacingWatcher): Memory {
  let memory = memories.get(p);
  if (memory === undefined) {
    memory = { tick: -1, suspicions: new Map() };
    memories.set(p, memory);
  }
  if (memory.tick !== p.game.tick) {
    memory.tick = p.game.tick;
    const team = ROLES.flatMap((role) => p.game.players(role));
    const guess = ({ slot, role, position }: TeammateView): TargetGuess => ({ kind: "player", slot, role, position });
    const players: Pool = { known: team.map(guess), hidden: team.filter((each) => isHidden(p, each)).map(guess) };
    const runners: Pool = {
      known: p.game.runners.map(({ id, position }) => ({ kind: "runner", id, position })),
      hidden: [],
    };
    for (const npc of [...p.game.healers, ...p.game.combatNpcs]) {
      const key = keyOf(npc);
      const pool = "sprayed" in npc && searchesFor(npc) === "runner" ? runners : players;
      memory.suspicions.set(key, suspect(p.game, npc, pool, memory.suspicions.get(key)));
    }
  }
  return memory;
}

/** Returns what the player makes of the npc's target. One out of view keeps what they last made of it. */
export function suspicionOf(p: FacingWatcher, npc: TargetingNpc): Suspicion | undefined {
  return watchFacings(p).suspicions.get(keyOf(npc));
}

function keyOf(npc: TargetingNpc): string {
  return `${"kind" in npc ? npc.kind : "healer"} ${npc.sighting}`;
}

function isHidden(p: FacingWatcher, { slot, seenOn }: TeammateView): boolean {
  return slot !== p.me.slot && seenOn < p.game.tick;
}
