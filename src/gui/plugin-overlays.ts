import type { DisplayOptions } from "../render/view";
import type { Game } from "../sim/game";
import { stallEndText } from "../ui/hud";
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
  | "showStallEndTime"
  | "showOpponentInfo"
  | "opponentHitpointsStyle"
  | "showXpDrops"
  | "showXpDropDamage"
  | "clientLayout"
>;

/**
 * Draws the plugin overlays over the game view: Opponent Information's panel, the viewer's Attack Timer or cannon shot
 * timer, the XP drops the XP Drop plugin's entry turns on, and BA Sim's stall end time over the scroller.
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
    if (options.showStallEndTime) {
      drawStallEnd(canvas, game, playerAnchors);
    }
  }
}

// one line above Attack Timer's text, so the scroller's own timer stays clear
const STALL_END_ABOVE = 14;
const STALL_END_COLOR = "#ffffff";

// draws the stall's end time centered over the scroller's head
function drawStallEnd({ ctx, assets }: GuiCanvas, game: Game, anchors: GuiFrame["playerAnchors"]): void {
  const scroller = game.participants.find(({ scroller }) => scroller)?.player;
  const anchor = scroller === undefined ? undefined : anchors.get(scroller);
  const text = stallEndText(game);
  if (anchor === undefined || text === null) {
    return;
  }
  const font = assets.fonts.plain12;
  font.draw(ctx, [{ text, color: STALL_END_COLOR }], {
    x: Math.round(anchor.aboveHead.x - font.width(text) / 2),
    y: Math.round(anchor.aboveHead.y - STALL_END_ABOVE),
  });
}
