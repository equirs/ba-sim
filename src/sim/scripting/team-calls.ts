import type { Game, Role } from "../game";
import type { Player } from "../player/player";
import { CombatCalls } from "./combat-calls";
import { EscapeCalls } from "./escape-calls";
import type { TeamMember } from "./game-view";
import type { TeamPlans } from "./team-plans";

/** The player who calls, with the healer code's reserves they saw miss their spawn checks, in seconds. */
export interface TeamCaller {
  readonly player: Player;
  readonly role: Role;
  readonly missedReserves: readonly number[];
}

/** The friends chat calls a player who keeps calling makes from what they see, besides the horn calls. */
export class TeamCalls {
  readonly #combat = new CombatCalls();
  readonly #escapes = new EscapeCalls();
  readonly #plans: TeamPlans | null;

  constructor(plans: TeamPlans | null) {
    this.#plans = plans;
  }

  /** Returns the calls owed now: "fe" and "re" from non-attackers, "no 48" from non-healers and a defender's "raa". */
  due(game: Game, { player, role, missedReserves }: TeamCaller, team: readonly TeamMember[]): string[] {
    return [
      ...(role === "attacker" ? [] : this.#combat.due(game, player, team)),
      ...(role === "healer" ? [] : this.#missing(missedReserves)),
      ...(role === "defender" ? this.#escapes.due(game, player) : []),
    ];
  }

  // the first teammate who saw a reserve miss its check calls it
  #missing(reserves: readonly number[]): string[] {
    return reserves.filter((time) => this.#plans?.claimMissingCall(time) ?? false).map((time) => `no ${time}`);
  }
}
