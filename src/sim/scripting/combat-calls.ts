import type { Game } from "../game";
import type { CombatNpc } from "../penance/combat-npcs/combat-npc";
import type { Player } from "../player/player";
import { inRenderDistance } from "../player/render-distance";
import type { TeamMember } from "./game-view";

const CALLS = { fighter: "fe", ranger: "re" } as const;

/**
 * Tracks a non-attacker's "Fe" and "Re" calls: one for each fighter or ranger that takes the player as its target in
 * view while no attacker is in render distance of the player or the npc, so the 2nd attacker knows to clean it up
 * later. One the attackers can still see and shoot, e.g. by its spawn, needs no call (user).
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
