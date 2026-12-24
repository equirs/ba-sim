import {
  ACCOUNT_TAB_SPRITES,
  EQUIPMENT_SPRITES,
  FILTER_BORDER_SPRITES,
  FILTER_BUTTON_SPRITES,
  ORB_SPRITES,
  PANEL_BORDER_SPRITES,
  PIN_PAD_SPRITES,
  PRAYER_SPRITES,
  SCROLLBAR_SPRITES,
  SPRITES,
  STONE_BUTTON_FIRST_SPRITE,
} from "../sprites";
import { PLAIN } from "./plain-colors";
import { drawIcon, drawSides, type Sides } from "./plain-shapes";
import { SPRITE_SIZES } from "./sprite-sizes";
import { iconLabels } from "./sprite-labels";

type Paint = (ctx: OffscreenCanvasRenderingContext2D, width: number, height: number) => void;

const fill =
  (color: string): Paint =>
  (ctx, width, height) => {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, width, height);
  };

const disc =
  (color: string, ring = false): Paint =>
  (ctx, width, height) => {
    ctx.beginPath();
    ctx.ellipse(width / 2, height / 2, width / 2 - 1, height / 2 - 1, 0, 0, 2 * Math.PI);
    if (ring) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.stroke();
    } else {
      ctx.fillStyle = color;
      ctx.fill();
    }
  };

// nothing, for art the plain interface leaves out
const blank: Paint = () => undefined;

// an empty outline, for an icon the sim doesn't act on
const faint: Paint = (ctx, width, height) => {
  ctx.strokeStyle = PLAIN.faint;
  ctx.strokeRect(2.5, 2.5, width - 5, height - 5);
};

const box =
  (color: string, edge: string): Paint =>
  (ctx, width, height) => {
    fill(color)(ctx, width, height);
    ctx.strokeStyle = edge;
    ctx.strokeRect(0.5, 0.5, width - 1, height - 1);
  };

// a nine-slice piece: TL, T, TR, L, C, R, BL, B, BR
const NINE_SLICE: readonly Sides[] = ["tl", "t", "tr", "l", "", "r", "bl", "b", "br"];
// a stone button's pieces: the corners TL, TR, BL, BR, then the left, top, right and bottom edges
const STONE_PIECES: readonly Sides[] = ["tl", "tr", "bl", "br", "l", "t", "r", "b"];

const piece =
  (color: string, sides: Sides): Paint =>
  (ctx, width, height) => {
    fill(color)(ctx, width, height);
    drawSides(ctx, sides, PLAIN.edge);
  };

// the backdrops, bars and frames, which fill flat
function backdrops(): Map<number, Paint> {
  const paints = new Map<number, Paint>([
    [SPRITES.panelBackground, fill(PLAIN.panel)],
    [SPRITES.transparentPanelBackground, fill(PLAIN.glass)],
    // the side panel draws its own outline around the background, so the frame is just a line under each tab row
    [SPRITES.tabBarTop, piece(PLAIN.panel, "b")],
    [SPRITES.tabBarBottom, piece(PLAIN.panel, "t")],
    [SPRITES.pillarLeft, blank],
    [SPRITES.pillarRight, blank],
    [SPRITES.chatBackground, fill(PLAIN.paper)],
    [SPRITES.chatTabBar, fill(PLAIN.stone)],
    [SPRITES.healthBarFull, fill(PLAIN.healthy)],
    [SPRITES.healthBarEmpty, fill(PLAIN.hurt)],
    [SPRITES.swordDecorLeft, fill(PLAIN.edge)],
    [SPRITES.swordDecorRight, fill(PLAIN.edge)],
    [PIN_PAD_SPRITES.backing, fill(PLAIN.panel)],
    [PIN_PAD_SPRITES.divider, fill(PLAIN.edge)],
    [ACCOUNT_TAB_SPRITES.shadeEdge, fill(PLAIN.shade)],
    [ACCOUNT_TAB_SPRITES.shadeMiddle, fill(PLAIN.shade)],
    [EQUIPMENT_SPRITES.lineVertical, fill(PLAIN.edge)],
    [EQUIPMENT_SPRITES.lineHorizontal, fill(PLAIN.edge)],
    [PRAYER_SPRITES.glow, box(PLAIN.glow, PLAIN.lit)],
    // the BA widget's icons beside its lines
    [SPRITES.waveIcon, blank],
    [SPRITES.listenIcon, blank],
    [SPRITES.callIcon, blank],
    [SPRITES.attackerHornIcon, blank],
    [SPRITES.defenderHornIcon, blank],
    [SPRITES.collectorHornIcon, blank],
    [SPRITES.healerHornIcon, blank],
  ]);
  Object.values(PANEL_BORDER_SPRITES).forEach((parts) => Object.values(parts).forEach((id) => paints.set(id, blank)));
  Object.values(FILTER_BORDER_SPRITES).forEach((id) => paints.set(id, fill(PLAIN.stone)));
  for (const [style, parts] of Object.entries(SCROLLBAR_SPRITES)) {
    const transparent = style === "transparent";
    paints.set(parts.track, fill(transparent ? PLAIN.glass : PLAIN.track));
    [parts.thumbTop, parts.thumbMiddle, parts.thumbBottom].forEach((id) => paints.set(id, fill(PLAIN.thumb)));
    [parts.up, parts.down].forEach((id) => paints.set(id, box(PLAIN.thumb, PLAIN.edge)));
  }
  return paints;
}

// the tab stones, buttons and their pieces
function buttons(): Map<number, Paint> {
  const selected = box(PLAIN.selected, PLAIN.edge);
  const paints = new Map<number, Paint>([
    [SPRITES.selectedTab, selected],
    [SPRITES.selectedTopLeftTab, selected],
    [SPRITES.selectedTopRightTab, selected],
    [SPRITES.selectedBottomLeftTab, selected],
    [SPRITES.selectedBottomRightTab, selected],
    [SPRITES.modernSelectedTab, selected],
    [SPRITES.modernTabStone, box(PLAIN.stone, PLAIN.edge)],
    [SPRITES.chatTab, box(PLAIN.stone, PLAIN.edge)],
    [SPRITES.chatTabHovered, box(PLAIN.button, PLAIN.edge)],
    [SPRITES.chatTabSelected, selected],
    [SPRITES.chatTabSelectedHovered, selected],
    [SPRITES.radioOff, disc(PLAIN.edge, true)],
    [SPRITES.radioOn, disc(PLAIN.lit)],
    [EQUIPMENT_SPRITES.slotFrame, box(PLAIN.slot, PLAIN.edge)],
    [ACCOUNT_TAB_SPRITES.button, box(PLAIN.button, PLAIN.edge)],
    [ACCOUNT_TAB_SPRITES.subTabEdge, fill(PLAIN.button)],
    [ACCOUNT_TAB_SPRITES.subTabMiddle, fill(PLAIN.button)],
    [PIN_PAD_SPRITES.digit, box(PLAIN.button, PLAIN.edge)],
  ]);
  NINE_SLICE.forEach((sides, i) => {
    paints.set(FILTER_BUTTON_SPRITES.off + i, piece(PLAIN.button, sides));
    paints.set(FILTER_BUTTON_SPRITES.on + i, piece(PLAIN.selected, sides));
  });
  STONE_PIECES.forEach((sides, i) => paints.set(STONE_BUTTON_FIRST_SPRITE + i, piece(PLAIN.button, sides)));
  return paints;
}

// the orbs' frames and globes, and the hitsplats
function discs(): Map<number, Paint> {
  return new Map<number, Paint>([
    [ORB_SPRITES.frame, blank],
    [ORB_SPRITES.frameHovered, blank],
    [ORB_SPRITES.empty, disc(PLAIN.orbEmpty)],
    [ORB_SPRITES.hitpointsFill, disc(PLAIN.hurt)],
    [ORB_SPRITES.poisonedHitpointsFill, disc(PLAIN.poison)],
    [ORB_SPRITES.prayerFill, disc(PLAIN.prayer)],
    [ORB_SPRITES.walkFill, disc(PLAIN.run)],
    [ORB_SPRITES.runFill, disc(PLAIN.run)],
    [ORB_SPRITES.specFill, disc(PLAIN.spec)],
    [ORB_SPRITES.specLitFill, disc(PLAIN.lit)],
    [SPRITES.blockHitsplat, disc(PLAIN.block)],
    [SPRITES.othersBlockHitsplat, disc(PLAIN.block)],
    [SPRITES.damageHitsplat, disc(PLAIN.hurt)],
    [SPRITES.othersDamageHitsplat, disc(PLAIN.hurt)],
    [SPRITES.poisonHitsplat, disc(PLAIN.poison)],
    [SPRITES.burnHitsplat, disc(PLAIN.burn)],
  ]);
}

/** Returns a stand-in for each sprite at its size: flat backdrops and buttons, colored discs, and labeled icons. */
export function plainSprites(): Map<number, ImageBitmap> {
  const paints = new Map([...backdrops(), ...buttons(), ...discs()]);
  const labels = iconLabels();
  const sprites = new Map<number, ImageBitmap>();
  for (const [id, [width, height]] of SPRITE_SIZES) {
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext("2d")!;
    const paint = paints.get(id);
    const label = labels.get(id);
    if (paint !== undefined) {
      paint(ctx, width, height);
    } else if (label?.text === "") {
      faint(ctx, width, height);
    } else if (label !== undefined) {
      drawIcon(ctx, width, height, label);
    } else {
      box(PLAIN.button, PLAIN.edge)(ctx, width, height);
    }
    sprites.set(id, canvas.transferToImageBitmap());
  }
  return sprites;
}
