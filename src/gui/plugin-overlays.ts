import type { DisplayOptions } from "../render/view";
import { attackTimerText, cannonShotTimerText, drawAttackTimer } from "./attack-timer";
import type { GuiCanvas } from "./gui-canvas";
import type { GuiFrame } from "./gui-frame";
import { OpponentInfo } from "./opponent-info";
import { drawXpDrops } from "./xp-drops";

type OverlayOptions = Pick<
  DisplayOptions,
  | "showAttackTimer"
  | "showLostAttackTicks"
  | "showCannonShotTicks"
  | "showOpponentInfo"
  | "opponentHitpointsStyle"
  | "showXpDrops"
  | "showXpDropDamage"
  | "clientLayout"
>;

/**
 * Draws the RuneLite plugin overlays over the game view: Opponent Information's panel and the viewer's Attack Timer or
 * cannon shot timer, and the XP drops the XP Drop plugin's entry turns on.
 */
export class PluginOverlays {
  private readonly opponent = new OpponentInfo();

  draw(canvas: GuiCanvas, { game, player, playerAnchors, progress }: GuiFrame, options: OverlayOptions): void {
    if (options.showXpDrops) {
      const layout = { layout: options.clientLayout, showDamage: options.showXpDropDamage };
      drawXpDrops(canvas, { game, player, time: game.ticks + progress }, layout);
    }
    this.opponent.update(game, player);
    if (options.showOpponentInfo) {
      this.opponent.draw(canvas, game.ticks, options.opponentHitpointsStyle);
    }
    const anchor = playerAnchors.get(player);
    // a shot stalls the player, so its countdown takes the attack timer's place
    const shotTimer = options.showCannonShotTicks ? cannonShotTimerText(game, player) : null;
    const timer =
      shotTimer ?? (options.showAttackTimer ? attackTimerText(player, game.ticks, options.showLostAttackTicks) : null);
    if (anchor !== undefined && timer !== null) {
      drawAttackTimer(canvas, anchor.aboveHead, timer);
    }
  }
}
