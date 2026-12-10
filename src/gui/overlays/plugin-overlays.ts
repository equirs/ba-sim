import type { DisplayOptions } from "../../render/view";
import type { Game } from "../../sim/game";
import { stallEndText } from "../../ui/hud";
import { attackTimerText, cannonShotTimerText, drawAttackTimer } from "./attack-timer";
import type { GuiCanvas } from "../gui-canvas";
import type { GuiFrame } from "../gui-frame";
import { drawHealerCode } from "../healer-codes/healer-code-overlay";
import { OpponentInfo } from "./opponent-info";
import { CORNER, GAP } from "./overlay-panel";
import { drawXpDrops } from "../minimap/xp-drops";
import { InventoryGrid, type InventoryGridFrame } from "./inventory-grid";
import { boostInfoBoxes, boostsOf, drawCompactBoosts } from "./boosts";
import { divineTimers } from "./divine-timers";
import { drawInfoBoxes } from "./infoboxes";

/** What Boosts Information and Timers & Buffs show, with their plugins' switches applied. */
export interface BuffOverlayOptions {
  readonly boostInfoBoxes: boolean;
  readonly compactBoosts: boolean;
  readonly divineTimers: boolean;
}

type InterfaceParts = "layout" | "tab" | "drag" | "now";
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
  | "showHealerCodes"
  | "healerCodeText"
  | "scriptHealerCodes"
>;

/**
 * Draws the plugin overlays over the game view: Opponent Information's panel, the viewer's Attack Timer or cannon shot
 * timer, the XP drops the XP Drop plugin's entry turns on, Boosts Information and Timers & Buffs, and BA Sim's stall
 * end time and healer code. The top-left panels stack in RuneLite's priority order, BA Sim's before the infoboxes.
 */
export class PluginOverlays {
  private readonly opponent = new OpponentInfo();
  private readonly inventoryGrid = new InventoryGrid();

  /** Draws the overlays over the interface: Inventory Grid's, while an item drags. */
  drawAboveWidgets(canvas: GuiCanvas, frame: GuiFrame, inventory: Pick<InventoryGridFrame, InterfaceParts>): void {
    const { pointer, slots, player } = frame;
    const quantityAt = (slot: number) => player.inventory.quantityAt(slot);
    this.inventoryGrid.draw(canvas, { ...inventory, pointer, slots, quantityAt }, frame.inventoryGrid);
  }

  // Opponent Information (high priority), the compact boosts (medium), BA Sim's healer code, and the infoboxes
  private drawTopLeft(canvas: GuiCanvas, frame: GuiFrame, options: OverlayOptions): void {
    const { game, player, buffs } = frame;
    let top = CORNER.y;
    const stack = (height: number) => (top += height === 0 ? 0 : height + GAP);
    this.opponent.update(game, player);
    if (options.showOpponentInfo) {
      stack(this.opponent.draw(canvas, game.ticks, options.opponentHitpointsStyle));
    }
    const boosts = boostsOf(player, game.ticks);
    if (buffs.compactBoosts) {
      stack(drawCompactBoosts(canvas, boosts, { x: CORNER.x, y: top }));
    }
    if (options.showHealerCodes) {
      stack(drawHealerCode(canvas, frame, options, top));
    }
    const boxes = [
      ...(buffs.boostInfoBoxes ? boostInfoBoxes(canvas.assets, boosts) : []),
      ...(buffs.divineTimers ? divineTimers(canvas.assets, player, game.ticks, frame.progress) : []),
    ];
    drawInfoBoxes(canvas, boxes, { x: CORNER.x, y: top });
  }

  draw(canvas: GuiCanvas, frame: GuiFrame, options: OverlayOptions): void {
    const { game, player, playerAnchors, progress } = frame;
    if (options.showXpDrops) {
      const layout = { layout: options.clientLayout, showDamage: options.showXpDropDamage };
      drawXpDrops(canvas, { game, player, time: game.ticks + progress }, layout);
    }
    this.drawTopLeft(canvas, frame, options);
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
