import type { DisplayOptions } from "../../render/view";
import { bagEggRuns } from "../../render/motion/count-labels";
import type { TextRun } from "../../render/text-run";
import { collectorLevelOf } from "../../sim/cannon/collector-level";
import type { Game } from "../../sim/game";
import type { Player } from "../../sim/player/player";

/** What the inventory draws for the collection bag. */
export interface BagView {
  /** The collector's level, which picks the bag's icon. */
  readonly collectorLevel: number;
  /** The counts drawn over the icon, empty for none. */
  readonly eggs: readonly TextRun[];
}

export function bagView(game: Game, player: Player, display: DisplayOptions): BagView {
  return {
    collectorLevel: collectorLevelOf(game.options),
    eggs: display.showBagEggs ? bagEggRuns(player.eggBag) : [],
  };
}
