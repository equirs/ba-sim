import type { Game } from "../../sim/game";
import type { CombatNpc } from "../../sim/penance/combat-npcs/combat-npc";
import type { Player } from "../../sim/player/player";
import { inRenderDistance } from "../../sim/player/render-distance";
import type { TeamMember } from "../views/game-view";

const CALLS = { fighter: "fe", ranger: "re" } as const;

/**
 * Tracks a non-attacker's "Fe" and "Re" calls, so the 2nd attacker can clean them up later. Each is for a fighter or
 * ranger that targets the player with no attacker in render distance. One the attackers can still see and shoot, e.g.
 * by its spawn, needs no call.
 */
export class CombatCalls {
  readonly #called = new Set<CombatNpc>();

  /** Returns the calls the player owes now, oldest npc first. */
  due(game: Game, player: Player, team: readonly TeamMember[]): string[] {
    const attackers = team.filter(({ role }) => role === "attacker").map((member) => member.player.position);
    const attackerNear = (at: Player["position"]) => attackers.some((position) => inRenderDistance(at, position));
    if (attackerNear(player.position)) {
      return [];
    }
    const { fighter, ranger } = game.combat;
    const owed = [...fighter.list, ...ranger.list].filter(
      (npc) =>
        npc.target === player &&
        !npc.dying &&
        !this.#called.has(npc) &&
        inRenderDistance(player.position, npc.position) &&
        !attackerNear(npc.position),
    );
    owed.forEach((npc) => this.#called.add(npc));
    return owed.map(({ kind }) => CALLS[kind]);
  }
}
