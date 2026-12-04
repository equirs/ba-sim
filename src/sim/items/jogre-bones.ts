import type { Game } from "../game";
import type { GroundItem } from "./ground-items";
import { NOTHING_INTERESTING } from "../commands/interactions";
import { notePhasing } from "../player/phasing";
import type { Player } from "../player/player";
import { sameTile, type Tile } from "../tile";

// kebbit claws on vambraces set the skilling timer to 3 unless it is running (OSRS Wiki: Tick manipulation)
const CLAWS_TIMER = 3;
// footage: a tinderbox use 2 ticks after the claws lights the bones at once; other ticks await BonesLogger
const LIGHTS_AFTER = 2;
// firemaking's step-off order: west, east, south, north
const STEP_ORDER = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
] as const;

/** A burn of jogre bones and the tile it stepped the player off. */
export interface BonesBurn {
  readonly on: number;
  readonly from: Tile;
  readonly to: Tile;
  readonly bones: GroundItem;
  /** The path the burn kept, which a click since replaced if the player's path is another. */
  readonly path: readonly Tile[];
}

/** A player's progress through the jogre bones step. */
export interface BonesState {
  /** The tick kebbit claws on the vambraces set the skilling timer. */
  clawsOn: number | null;
  burn: BonesBurn | null;
}

/** Starts the skilling timer of the kebbit claws manip, unless it is still running. */
export function useClawsOnVambraces(game: Game, player: Player): void {
  const { clawsOn } = player.bones;
  if (clawsOn === null || game.ticks - clawsOn >= CLAWS_TIMER) {
    player.bones.clawsOn = game.ticks;
  }
}

/**
 * Burns jogre bones under the player and steps them off a tile before they move, so they cover 3 tiles while running.
 * The burn drops the interaction they walked to but keeps the path (footage). Without the claws manip, firemaking's
 * normal cooldown applies, which isn't built, so nothing happens.
 */
export function burnBones(game: Game, player: Player): void {
  const { clawsOn, burn } = player.bones;
  // BaSim: never on two ticks in a row
  if (clawsOn === null || game.ticks - clawsOn !== LIGHTS_AFTER || burn?.on === game.ticks - 1) {
    game.message(NOTHING_INTERESTING, player);
    return;
  }
  player.inventory.remove("jogre-bones");
  const bones: GroundItem = { kind: "jogre-bones", tile: player.position, good: false };
  game.ground.add(bones);
  player.interaction = null;
  player.bones.clawsOn = null;
  const from = player.position;
  stepOff(game, player, null);
  player.bones.burn = { on: game.ticks, from, to: player.position, bones, path: player.path };
}

/**
 * Burns the bones up a tick after they were lit. A player who walked back onto the tile they stepped off steps off it
 * again, but not onto the tile of the first step (BaSim). The path the burn kept ends after the next tick's move, unless
 * a click replaced it.
 */
export function tickBones(game: Game, player: Player): void {
  const { burn } = player.bones;
  if (burn?.on === game.ticks - 1) {
    game.ground.remove(burn.bones);
    if (sameTile(player.position, burn.from)) {
      stepOff(game, player, burn.to);
    }
  } else if (burn?.on === game.ticks - 2 && player.path === burn.path) {
    player.stop();
  }
}

function stepOff(game: Game, player: Player, skip: Tile | null): void {
  const { x, y } = player.position;
  for (const [dx, dy] of STEP_ORDER) {
    const to = { x: x + dx, y: y + dy };
    if ((skip === null || !sameTile(to, skip)) && game.map.canStep(player.position, dx, dy)) {
      const from = player.position;
      player.position = to;
      player.stepsThisTick.push(to);
      notePhasing(game, player, from, [to]);
      return;
    }
  }
}
