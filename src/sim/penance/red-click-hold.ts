import type { NpcRef } from "../commands/spells";
import { sameNpc } from "../commands/spells";
import type { Target } from "../commands/commands";
import type { Game } from "../game";
import type { Player } from "../player/player";
import { sameTile, type Tile } from "../tile";

/**
 * Returns whether the NPC can't path this tick: a player who last cast at or attacked it stands under it while red
 * clicking. Red clicking means having an action pending, or having clicked one last tick.
 */
export function heldByRedClick(game: Game, npc: NpcRef, at: Tile): boolean {
  return game.participants.some(({ player }) => holdsByRedClick(game, player, npc, at));
}

/** Returns whether this player's red clicks hold the NPC, as {@link heldByRedClick} checks for all of them. */
export function holdsByRedClick(game: Game, player: Player, npc: NpcRef, at: Tile): boolean {
  return sameNpc(player.castAt, npc) && sameTile(player.position, at) && redClicking(player, game.ticks);
}

// an inventory click drops the interaction once this tick's NPCs have moved, but already ends the red click
function redClicking(player: Player, tick: number): boolean {
  return !player.dropsInteraction && (player.interaction !== null || player.redClickedOn === tick - 1);
}

/**
 * Returns the NPC the player last interacted with after clicking the target. Casts and attacks set it; feeding or using
 * an item on another NPC clears it.
 */
export function castAtAfter(castAt: NpcRef | null, target: Target): NpcRef | null {
  if (target.kind === "cast") {
    return target.npc;
  }
  if (target.kind === "attack") {
    return { kind: target.npc, id: target.id };
  }
  const other = target.kind === "healer" ? target : target.kind === "use" ? npcOf(target.on) : null;
  return other === null || sameNpc(castAt, other) ? castAt : null;
}

function npcOf(on: Extract<Target, { kind: "use" }>["on"]): NpcRef | null {
  return "id" in on && on.kind !== "object" ? { kind: on.kind, id: on.id } : null;
}
