import type { AttackStyle } from "../wave/calls";
import type { EggItem } from "../items/items";
import type { Game } from "../game";
import type { Player } from "../player/player";
import type { Slot } from "../player/scroll-order";
import type { Command } from "../commands/commands";
import type * as BaSim from "./module/core/api";
import { Clicks } from "./clicks";
import type { TeamMember } from "./game-view";
import { PlayerApi } from "./player-api";
import { PlayerView } from "./player-view";
import type { SeatsShared } from "./team-plans";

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
