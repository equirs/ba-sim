import type { DisplayOptions } from "../../render/view";
import { roleLevel } from "../../sim/player/role-level";
import type { Game } from "../../sim/game";
import { stallEndText } from "../../ui/hud";
import { attackTimerText, cannonShotTimerText, drawAttackTimer } from "./attack-timer";
import type { GuiCanvas } from "../gui-canvas";
import type { GuiFrame } from "../gui-frame";
import { drawHealerCode } from "../healer-codes/healer-code-overlay";
import { OpponentInfo } from "./opponent-info";
import { drawXpDrops } from "../minimap/xp-drops";
import { InventoryGrid, type InventoryGridFrame } from "./inventory-grid";
import { boostInfoBoxes, boostsOf, drawCompactBoosts } from "./boosts";
import { divineTimers } from "./divine-timers";
import { drawInfoBoxes } from "./infoboxes";
import { drawVisualMetronome } from "./visual-metronome";
import { OverlayArranger, type ArrangedOverlay } from "../overlay-layout/overlay-arranger";

// RuneLite's overlay priorities
const PRIORITY = { high: 0.75, medium: 0.5, default: 0.25 } as const;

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
  | "colorHealerCodes"
  | "swapHealerCodes"
  | "healerCodeText"
  | "scriptHealerCodes"
>;

/**
 * Draws the overlays of the plugins that are on. The panels stack in their snap corners in RuneLite's priority order,
 * BA Sim's before the infoboxes, unless the player moved them.
 */
export class PluginOverlays {
  readonly arranger: OverlayArranger;
  private readonly opponent = new OpponentInfo();
  private readonly inventoryGrid = new InventoryGrid();
  // the panels this frame, which the moved ones draw from over the interface
  private arranged: readonly ArrangedOverlay[] = [];

  constructor(storage: Storage | null) {
    this.arranger = new OverlayArranger(storage);
  }

  /** Draws the overlays over the interface: the moved panels, and Inventory Grid's while an item drags. */
  drawAboveWidgets(canvas: GuiCanvas, frame: GuiFrame, inventory: Pick<InventoryGridFrame, InterfaceParts>): void {
    this.arranger.drawMoved(canvas.ctx, this.arranged);
    const { pointer, slots, player } = frame;
    const quantityAt = (slot: number) => player.inventory.quantityAt(slot);
    const collectorLevel = roleLevel(frame.game.options, "collector");
    const items = { slots, quantityAt, collectorLevel };
    this.inventoryGrid.draw(canvas, { ...inventory, ...items, pointer }, frame.inventoryGrid);
  }

  /** Draws the overlays under the interface: the panels in their snap corners, and those over the game view. */
  draw(canvas: GuiCanvas, frame: GuiFrame, options: OverlayOptions & { readonly chatCollapsed: boolean }): void {
    const { game, player, playerAnchors, progress } = frame;
    if (options.showXpDrops) {
      const layout = { layout: options.clientLayout, showDamage: options.showXpDropDamage };
      drawXpDrops(canvas, { game, player, time: game.ticks + progress }, layout);
    }
    this.arranger.begin(canvas.view, options.clientLayout, frame.pointer, options.chatCollapsed);
    this.arranged = this.panels(canvas, frame, options);
    this.arranger.drawStacked(canvas.ctx, this.arranged);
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

  // Opponent Information (high priority), the compact boosts (medium), BA Sim's healer code, the infoboxes and
  // Visual Metronome's box
  private panels(canvas: GuiCanvas, frame: GuiFrame, options: OverlayOptions): ArrangedOverlay[] {
    const { game, player, buffs, visualMetronome } = frame;
    this.opponent.update(game, player);
    const boosts = boostsOf(player, game.ticks);
    const boxes = [
      ...(buffs.boostInfoBoxes ? boostInfoBoxes(canvas.assets, boosts) : []),
      ...(buffs.divineTimers ? divineTimers(canvas.assets, player, game.ticks, frame.progress) : []),
    ];
    const panel = (name: string, priority: number, render: ArrangedOverlay["render"]): ArrangedOverlay => ({
      name,
      position: "top-left",
      priority,
      render,
    });
    return [
      ...(options.showOpponentInfo
        ? [
            panel("opponent-info", PRIORITY.high, (at) =>
              this.opponent.draw(canvas, at, game.ticks, options.opponentHitpointsStyle),
            ),
          ]
        : []),
      ...(buffs.compactBoosts
        ? [
            {
              ...panel("boosts", PRIORITY.medium, (at) => drawCompactBoosts(canvas, boosts, at)),
              // just above the chatbox
              position: "bottom-left" as const,
            },
          ]
        : []),
      ...(options.showHealerCodes
        ? [panel("healer-code", PRIORITY.default, (at) => drawHealerCode(canvas, frame, options, at))]
        : []),
      panel("infoboxes", PRIORITY.default, (at) => drawInfoBoxes(canvas, boxes, at)),
      ...(visualMetronome === null
        ? []
        : [
            {
              ...panel("visual-metronome", PRIORITY.default, (at) => drawVisualMetronome(canvas, visualMetronome, at)),
              position: "above-chatbox-right" as const,
            },
          ]),
    ];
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
