import type { CombatNpcView } from "../../ba-sim/core/api";
import type { Player } from "../../sim/player/player";
import { inRenderDistance } from "../../sim/player/render-distance";
import type { TeamMember } from "../views/game-view";

const CALLS = { fighter: "fe", ranger: "re" } as const;

/**
 * Tracks a non-attacker's "Fe" and "Re" calls, so the 2nd attacker can clean them up later. Each is for a fighter or
 * ranger that seems to target the player with no attacker in render distance. One the attackers can still see and shoot, e.g.
 * by its spawn, needs no call.
 */
export class CombatCalls {
  readonly #called = new Set<string>();

  /** Returns the calls the player owes now, given the npcs in view that seem to target them. */
  due(chasers: readonly CombatNpcView[], player: Player, team: readonly TeamMember[]): string[] {
    const attackers = team.filter(({ role }) => role === "attacker").map((member) => member.player.position);
    const attackerNear = (at: Player["position"]) => attackers.some((position) => inRenderDistance(at, position));
    if (attackerNear(player.position)) {
      return [];
    }
    const key = ({ kind, sighting }: CombatNpcView) => `${kind} ${sighting}`;
    const owed = chasers.filter((npc) => !npc.dying && !this.#called.has(key(npc)) && !attackerNear(npc.position));
    owed.forEach((npc) => this.#called.add(key(npc)));
    return owed.map(({ kind }) => CALLS[kind]);
  }
}
