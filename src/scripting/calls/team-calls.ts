import type { Game, Role } from "../../sim/game";
import type { Player } from "../../sim/player/player";
import { inRenderDistance } from "../../sim/player/render-distance";
import { CombatCalls } from "./combat-calls";
import { EscapeCalls } from "./escape-calls";
import type { TeamMember } from "../views/game-view";
import type { CombatNpcView } from "../../ba-sim/core/api";
import { typedTime } from "../../ba-sim/core/time";
import { SPAWN_CALL } from "../sightings/healer-spawns";
import { scrollerOf } from "../views/stall-knowledge";
import type { TeamPlans } from "../run/team-plans";

/** The player who calls, with the healer code's reserves they saw miss their spawn checks, in seconds. */
export interface TeamCaller {
  readonly player: Player;
  readonly role: Role;
  readonly missedReserves: readonly number[];
  /** The messages the player's script typed for the tick. */
  readonly typed: readonly string[];
  /** Returns the fighters and rangers in view that seem to target the player. */
  readonly chasers: () => readonly CombatNpcView[];
  /** Returns the tick a healer player is sure the next healer comes out on, or null. */
  readonly sureSpawn: () => number | null;
}

/** The friends chat calls a player who keeps calling makes from what they see, besides the horn calls. */
export class TeamCalls {
  readonly #combat = new CombatCalls();
  readonly #escapes = new EscapeCalls();
  readonly #plans: TeamPlans | null;
  // the missed reserves the player has called or left to others
  readonly #settled = new Set<number>();

  constructor(plans: TeamPlans | null) {
    this.#plans = plans;
  }

  /** Returns the calls owed now: "fe" and "re" from non-attackers, "no 48" or a healer's "54sp" and a defender's "raa". */
  due(game: Game, caller: TeamCaller, team: readonly TeamMember[]): string[] {
    const { player, role } = caller;
    return [
      ...(role === "attacker" ? [] : this.#combat.due(caller.chasers(), player, team)),
      ...this.#missing(game, caller, team),
      ...(role === "defender" ? this.#escapes.due(game, player) : []),
    ];
  }

  // The first player who saw a reserve miss its check calls it. Teammates leave it to healer players they see near the
  // spawn, who call it for a main that can't see the spawn.
  #missing(game: Game, caller: TeamCaller, team: readonly TeamMember[]): string[] {
    const { player, role, missedReserves } = caller;
    const fresh = missedReserves.filter((time) => !this.#settled.has(time));
    fresh.forEach((time) => this.#settled.add(time));
    const told = role === "healer" ? [scrollerOf(game)] : healerPlayers(team);
    if (fresh.length === 0 || told.every((other) => other === null || watchesSpawn(game, player, other))) {
      return [];
    }
    const owed = fresh.filter((time) => role !== "healer" || !calledLater(game, caller, time));
    return owed.filter((time) => this.#plans?.claimMissingCall(time) ?? false).map((time) => missingCall(caller, time));
  }
}

function healerPlayers(team: readonly TeamMember[]): Player[] {
  return team.filter(({ role }) => role === "healer").map(({ player }) => player);
}

// whether the viewer has the other player in view, in render distance of the healer spawn
function watchesSpawn(game: Game, viewer: Player, { position }: Player): boolean {
  return inRenderDistance(viewer.position, position) && inRenderDistance(position, game.layout.healerSpawn);
}

// a healer player sure of the late spawn calls it, e.g. "48sp" for a 42s, and anyone else calls the miss
function missingCall({ role, sureSpawn }: TeamCaller, time: number): string {
  const spawn = role === "healer" ? sureSpawn() : null;
  return spawn === null ? `no ${time}` : `${typedTime(spawn)}sp`;
}

// whether the healer player has typed a spawn later than the missed one already, e.g. a script's own "60sp"
function calledLater(game: Game, { player, typed }: TeamCaller, time: number): boolean {
  const sent = game.messages.filter(({ from }) => from === player).map(({ text }) => text);
  return [...sent, ...typed].some((text) => Number(SPAWN_CALL.exec(text)?.[1] ?? 0) > time);
}
