import type { Game } from "../game";
import { hasLineOfSight } from "../map/line-of-sight";
import { pathToClosest } from "../player/pathing";
import type { Player } from "../player/player";
import { tilesNextTo, type Actor } from "../player/reach";
import { SPELL_RANGE } from "../scripting/module/mechanics";
import { chebyshev, sameTile } from "../tile";
import type { Target } from "./commands";
import type { NpcRef } from "./spells";

type CastTarget = Extract<Target, { kind: "cast" }>;

/** The reply to a cast in range. The client names the rune missing, which the sim leaves out. */
export const NO_RUNES = "You do not have enough runes to cast this spell.";

/** Returns the NPC, or undefined if it died or left. */
export function castNpc(game: Game, { kind, id }: NpcRef): Actor | undefined {
  switch (kind) {
    case "healer":
      return game.healers.living(id);
    case "runner":
      return game.runners.list.find((runner) => runner.id === id && !runner.dying);
    default:
      return game.combat[kind].living(id);
  }
}

/** Walks into range and sight of the NPC, then fails the cast for want of runes and stops. */
export function tryCast(game: Game, player: Player, { npc }: CastTarget): void {
  const actor = castNpc(game, npc);
  if (actor === undefined) {
    player.interaction = null;
    player.stop();
  } else if (inRange(game, player, actor)) {
    player.interaction = null;
    player.stop();
    game.message(NO_RUNES, player);
  } else if (player.path.length <= 1) {
    player.follow(pathToClosest(game.map, player.position, tilesNextTo(game.map, actor.position)));
  }
}

// a player on the NPC's tile has to step off it first
function inRange(game: Game, player: Player, { position }: Actor): boolean {
  return (
    !sameTile(player.position, position) &&
    chebyshev(player.position, position) <= SPELL_RANGE &&
    hasLineOfSight(game.map, player.position, position)
  );
}
