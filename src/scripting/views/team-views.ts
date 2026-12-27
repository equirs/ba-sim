import type { Game } from "../../sim/game";
import type { Player } from "../../sim/player/player";
import type { Slot } from "../../sim/player/scroll-order";
import type { Trap } from "../../sim/wave/trap";
import type { TeamMember } from "./game-view";
import type { TeammateView, TrapView } from "../../ba-sim/core/api";
import { copyTile } from "./penance-view-builders";
import { inCombat, isIdle, playerSplats } from "./player-view";

/** Returns the teammate as another player sees them now. */
export function viewTeammate(game: Game, { slot, role, name, player }: TeamMember): TeammateView {
  const { destination } = player;
  return {
    slot,
    role,
    name,
    position: copyTile(player.position),
    destination: destination === null ? null : copyTile(destination),
    seenOn: game.ticks,
    idle: isIdle(player),
    hitsplats: playerSplats(player),
    hitpoints: player.health.hitpoints,
    poisoned: player.health.poison.active,
    inCombat: inCombat(game, player),
    alchedOn: player.alchedOn,
  };
}

export function viewTrap(trap: Trap): TrapView {
  return { charges: trap.charges, needsRepair: trap.needsRepair };
}

/** Returns a lookup of a player's slot, or null for one not on the team. */
export function slotFinder(team: readonly TeamMember[]): (player: Player | null) => Slot | null {
  return (player) => team.find((member) => member.player === player)?.slot ?? null;
}
