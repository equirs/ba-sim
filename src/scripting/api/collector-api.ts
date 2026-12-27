import type { AttackStyle } from "../../sim/wave/calls";
import type { EggItem } from "../../sim/items/items";
import type { Game } from "../../sim/game";
import type { Player } from "../../sim/player/player";
import type { Slot } from "../../sim/player/scroll-order";
import type { Command } from "../../sim/commands/commands";
import type * as BaSim from "../../ba-sim/core/api";
import { Clicks } from "./clicks";
import type { TeamMember } from "../views/game-view";
import { PlayerApi } from "./player-api";
import { PlayerView } from "../views/player-view";
import type { SeatsShared } from "../run/team-plans";

export class CollectorApi extends PlayerApi<EggItem, AttackStyle> implements BaSim.CollectorApi {
  override readonly me: CollectorView;
  override readonly clicks: CollectorClicks;

  constructor(game: Game, me: TeamMember, team: readonly TeamMember[], shared: SeatsShared | null = null) {
    super(game, me, team, shared);
    this.me = new CollectorView(game, me.player, me.slot);
    this.clicks = new CollectorClicks(me.player);
  }
}

export class CollectorClicks extends Clicks implements BaSim.CollectorClicks {
  emptyBag(): Command {
    return { type: "empty-bag" };
  }

  convertEggs(): Command {
    return { type: "interact", target: { kind: "converter" } };
  }
}

export class CollectorView extends PlayerView implements BaSim.CollectorView {
  readonly #player: Player;

  constructor(game: Game, player: Player, slot: Slot) {
    super(game, player, slot);
    this.#player = player;
  }

  get bagEggs(): number {
    return this.#player.eggBag.length;
  }
}
