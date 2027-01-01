import type { Game } from "../../../sim/game";
import type { Target } from "../../../sim/commands/commands";
import { castNpc } from "../../../sim/commands/spell-cast";
import { interactionActor } from "../../../sim/commands/target-tiles";
import type { Player } from "../../../sim/player/player";
import type { Actor } from "../../../sim/player/reach";
import type { Point } from "../../camera";
import type { PlayerMotion } from "../../motion/player-motion";
import type { TurnGoal } from "./actor-turning";

/**
 * Returns what a player turns toward: who they attack, cast on or walk to use an item on, else the tile they turned to
 * face, else the way they step.
 */
export function playerTurnGoal(
  game: Game,
  player: Player,
  { at, step }: PlayerMotion,
  placeOf: (actor: Actor) => Point,
): TurnGoal {
  const { interaction } = player;
  const { facing } = player.appearance;
  const actor = interaction === null ? null : facedActor(game, interaction);
  return {
    at,
    faceTile: actor !== null || facing === null || step !== null ? null : { x: facing.x + 0.5, y: facing.y + 0.5 },
    faceActor: actor === null ? null : placeOf(actor),
    step,
  };
}

function facedActor(game: Game, target: Target): Actor | null {
  switch (target.kind) {
    case "attack":
      return game.combat[target.npc].living(target.id) ?? null;
    case "cast":
      return castNpc(game, target.npc) ?? null;
    default:
      return interactionActor(game, target);
  }
}
