import type { Command } from "../commands/commands";
import type { Game } from "../game";
import { interactionPath } from "../commands/interactions";
import { Player } from "./player";
import type { Tile } from "../tile";
import { freezeTicks, STALLS } from "../wave/stalls";
import { EMOTE_STALL_TICKS } from "../timings";

export interface MovementPreview {
  readonly destination: Tile | null;
  /** The tile the player stands on at the end of each coming tick, so running skips every other tile. */
  readonly landings: readonly Tile[];
  /** Every tile the player enters, with the ones a run passes through. */
  readonly steps: readonly Tile[];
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
  ghost.pathRunning = player.pathRunning;
  // a busy player stays put through the tick their activity finishes
  ghost.stallTicks = player.activity === null ? player.stallTicks : player.activity.finishesOn - game.ticks;
  ghost.follow([...player.path]);
  if (player.activity === null) {
    // the player's steps are last tick's until the next tick begins
    const moving = player.stepsThisTick.length > 0;
    pending.forEach((command) => applyToGhost(game, ghost, command, moving));
  }
  const destination = ghost.destination;
  const landings: Tile[] = [];
  const steps: Tile[] = [];
  for (let tick = 0; tick < MAX_TICKS && ghost.destination !== null; tick++) {
    ghost.stepsThisTick = [];
    if (!ghost.holdForStall()) {
      ghost.move(game.map);
    }
    landings.push(ghost.position);
    steps.push(...ghost.stepsThisTick);
  }
  return { destination, landings, steps };
}

function applyToGhost(game: Game, ghost: Player, command: Command, moving: boolean): void {
  switch (command.type) {
    case "walk":
      ghost.walkTo(game.map, command.target);
      ghost.setPathSpeed(command.ctrl);
      break;
    case "interact":
      ghost.follow(interactionPath(game, ghost.position, command.target));
      ghost.setPathSpeed(command.ctrl);
      break;
    case "toggle-run":
      ghost.running = !ghost.running;
      break;
    case "emote":
      ghost.stallTicks = EMOTE_STALL_TICKS;
      ghost.stop();
      break;
    case "cape-emote":
      // with a cape worn or not
      ghost.stop();
      break;
    case "stall":
      ghost.stallTicks = freezeTicks(command.stall, moving);
      if (!STALLS[command.stall].keepsDestination) {
        ghost.stop();
      }
      break;
    default:
      break;
  }
}
