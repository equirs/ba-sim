import type { Command } from "../../sim/commands/commands";
import type { Game, Role } from "../../sim/game";
import type { Player } from "../../sim/player/player";
import { callToTell, CHAT_CALL_LETTERS, HORNS } from "../../sim/wave/horn-calls";
import { busyNextTick } from "./call-timing";
import type { Clicks } from "../api/clicks";
import type * as BaSim from "../../ba-sim/core/api";
import { partnerNeedsCall, type HealerNews } from "./needed-calls";

/** The call a seat owes its partner since the last call change. */
export class OwedHornCall {
  // the call change whose call the seat typed in friends chat, after alching its horn
  #chattedOn: number | null = null;

  constructor(
    private readonly game: Game,
    private readonly player: Player,
    private readonly role: Role,
    private readonly clicks: Clicks,
  ) {}

  /**
   * Returns the call, if the seat hasn't told it since the change and the partner needs it: by horn, or in friends chat
   * for a healer who alched the horn.
   */
  due(p: BaSim.PlayerApi, news: HealerNews | null): Command[] {
    const { game, player, role } = this;
    const call = callToTell(game, role);
    if (call === null || game.horns.toldBy(player) === call || !partnerNeedsCall(p, role, game.callChangedOn, news)) {
      return [];
    }
    if (player.inventory.count(HORNS[role].horn) > 0) {
      return busyNextTick(game, player) ? [] : [this.clicks.tell(call)];
    }
    const typed = CHAT_CALL_LETTERS[call];
    if (role !== "healer" || typed === undefined || this.#chattedOn === game.callChangedOn) {
      return [];
    }
    this.#chattedOn = game.callChangedOn;
    return [this.clicks.chat(typed)];
  }
}
