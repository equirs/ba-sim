import type { Target } from "../commands";
import type { Game } from "../game";
import { damageBy } from "../hits";
import { ARROWS } from "../items";
import { pathToClosest } from "../pathing";
import type { Player } from "../player";
import { tilesNextTo } from "../reach";
import { chebyshev } from "../tile";

// The presets' stand-in for combat until they play real attacks: with arrows, every attack is a killing blow from as
// far as a 3rd age bow reaches.
const ATTACK_RANGE = 9;
const ATTACK_COOLDOWN_TICKS = 3;

function hasArrows(player: Player): boolean {
  return player.equipment.ammo !== null || ARROWS.some((arrow) => player.inventory.count(arrow) > 0);
}

/** Walks into range of the npc, then kills it once the player's attack is ready. */
export function tryStandInAttack(game: Game, player: Player, target: Extract<Target, { kind: "attack" }>): void {
  const group = game.combat[target.npc];
  const npc = group.living(target.id);
  if (npc === undefined || !hasArrows(player)) {
    player.interaction = null;
    player.stop();
    return;
  }
  if (chebyshev(player.position, npc.position) > ATTACK_RANGE) {
    if (player.path.length <= 1) {
      player.follow(pathToClosest(game.map, player.position, tilesNextTo(game.map, npc.position)));
    }
    return;
  }
  player.stop();
  player.requestFace(npc.position);
  if (game.ticks >= player.attackReadyOn) {
    player.interaction = null;
    player.attackReadyOn = game.ticks + ATTACK_COOLDOWN_TICKS;
    player.animation = { kind: "attack", tick: game.ticks };
    npc.takeHit(npc.hitpoints, game.ticks, damageBy(player));
    group.kill(npc, game.ticks);
  }
}
