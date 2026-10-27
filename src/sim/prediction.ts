import type { Command } from "./commands";
import type { Game } from "./game";
import { interactionPath } from "./interactions";
import { Player } from "./player";
import type { Tile } from "./tile";
import { EMOTE_STALL_TICKS } from "./timings";

export interface MovementPreview {
  readonly destination: Tile | null;
  /** The tile the player stands on at the end of each coming tick, so running skips every other tile. */
  readonly landings: readonly Tile[];
}

// a path in a 64x64 region can't take longer than this
const MAX_TICKS = 128;

/**
 * Predicts the player's movement over the coming ticks, applying commands not yet processed first, as the next tick
 * will. Only movement is predicted: no NPC blocks players, so it can't change.
 */
export function previewMovement(game: Game, player: Player, pending: readonly Command[]): MovementPreview {
  const ghost = new Player(player.position);
  ghost.running = player.running;
  ghost.stallTicks = player.stallTicks;
  ghost.follow([...player.path]);
  if (player.activity === null) {
    pending.forEach((command) => applyToGhost(game, ghost, command));
  }
  const destination = ghost.destination;
  const landings: Tile[] = [];
  for (let tick = 0; tick < MAX_TICKS && ghost.destination !== null; tick++) {
    if (ghost.stallTicks > 0) {
      ghost.stallTicks--;
    } else {
      ghost.move(game.map);
    }
    landings.push(ghost.position);
  }
  return { destination, landings };
}

function applyToGhost(game: Game, ghost: Player, command: Command): void {
  switch (command.type) {
    case "walk":
      ghost.walkTo(game.map, command.target);
      break;
    case "interact":
      ghost.follow(interactionPath(game, ghost.position, command.target));
      break;
    case "toggle-run":
      ghost.running = !ghost.running;
      break;
    case "emote":
      ghost.stallTicks = EMOTE_STALL_TICKS;
      break;
    default:
      break;
  }
}
