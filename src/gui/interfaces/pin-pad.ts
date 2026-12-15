import type { Point } from "../../render/camera";
import type { ClientLayout } from "../../render/view";
import { PIN_LENGTH } from "../../sim/items/bank-pin";
import type { Command } from "../../sim/commands/commands";
import type { Player } from "../../sim/player/player";
import { Rng } from "../../sim/rng";
import type { MenuOption } from "../../ui/menus/menu-options";
import type { GuiCanvas, Size } from "../gui-canvas";
import { PANEL_BORDER_SPRITES, PIN_PAD_SPRITES } from "../sprites";
import type { Rect } from "../tabs/side-panel-layout";
import { mainModalOrigin } from "../viewport";

// interface 213 from its widget dump and client scripts 228 (steelborder), 653 (bankpin_keypad_set) and 679
// (bankpin_button_setup), in pixels from the pad's top-left
const PAD = { x: 12, y: 20, width: 488, height: 305 };
const BORDER = { corner: { width: 25, height: 30 }, edge: 36, inset: 15, dividerTop: 14, dividerHeight: 26 };
// the title is the server's (stand-in), as is the instruction under it
const TITLE = { text: "Bank of Gielinor", x: 8, y: 9, height: 20, color: "#ff0000" };
const INSTRUCTION = { text: "Please enter your PIN using the buttons below.", top: 37, color: "#ff981f" };
const STEP = { top: 60, color: "#ffffff" };
const LINE_HEIGHT = 20;
const HINTS = { lefts: [412, 428, 444, 460], top: 8, size: 16, color: "#ffff00" };
const STEPS = [
  "First click the FIRST digit.",
  "Now click the SECOND digit.",
  "Time for the THIRD digit.",
  "Finally, the FOURTH digit.",
];
const SUBMITTING = "Submitting...";
const CHEST = { x: 363, y: 75 };
const COINS = { x: 399, y: 137 };
const EXIT = { x: 310, y: 222, width: 158, height: 60, text: "Exit", textTop: 5, textHeight: 25, color: "#ff0000" };
const BOX_SIZE = 64;
const BOXES: readonly Point[] = [
  { x: 21, y: 83 },
  { x: 115, y: 83 },
  { x: 209, y: 83 },
  { x: 293, y: 83 },
  { x: 21, y: 155 },
  { x: 115, y: 155 },
  { x: 209, y: 155 },
  { x: 21, y: 227 },
  { x: 115, y: 227 },
  { x: 209, y: 227 },
];
// a digit's text box, placed at random within its box
const DIGIT = { width: 10, height: 15, margin: 5, color: "#ff7f00" };
// the hovered box's white wash (transparency 245 of 255), which hides its digit
const HOVER_ALPHA = 10 / 255;

/** Where each digit shows: the box it's in, and its text's offset in the box. */
interface Shuffle {
  readonly boxes: readonly number[];
  readonly offsets: readonly Point[];
}

/**
 * The bank PIN pad's client side: the digits clicked or typed so far, and the boxes the digits shuffle into after each.
 * The client sends the PIN once its last digit is in. Shuffles are seeded by the pad's opening, so replays match.
 */
export class PinPad {
  private openedOn: number | null = null;
  private digits: number[] = [];
  private shuffle: Shuffle = shuffled(0);

  // follows the viewed player's pad, starting over whenever it opens again
  private update(player: Player): void {
    if (player.pinPadOpenedOn !== this.openedOn) {
      this.openedOn = player.pinPadOpenedOn;
      this.digits = [];
      this.shuffle = shuffled(this.seed());
    }
  }

  /** Returns the command a key sends to the player's open pad: a digit enters it, and the last sends the PIN. */
  key(player: Player, key: string): Command | null {
    this.update(player);
    return this.openedOn !== null && /^\d$/.test(key) ? this.enter(Number(key)) : null;
  }

  /** Draws the viewed player's pad while it's open. */
  draw(canvas: GuiCanvas, player: Player, layout: ClientLayout, pointer: Point | null): void {
    this.update(player);
    if (this.openedOn === null) {
      return;
    }
    const origin = padOrigin(canvas.view, layout);
    drawSteelBorder(canvas, origin);
    const centered = (line: string, top: number, color: string) => {
      const x = origin.x + ((PAD.width - canvas.assets.fonts.bold12.width(line)) >> 1);
      drawBold(canvas, line, { x, y: origin.y + top }, color);
    };
    drawBold(canvas, TITLE.text, { x: origin.x + TITLE.x, y: origin.y + TITLE.y }, TITLE.color);
    centered(INSTRUCTION.text, INSTRUCTION.top, INSTRUCTION.color);
    centered(STEPS[this.digits.length] ?? SUBMITTING, STEP.top, STEP.color);
    this.drawHints(canvas, origin);
    const sprite = (id: number) => canvas.assets.sprites.get(id)!;
    canvas.ctx.drawImage(sprite(PIN_PAD_SPRITES.chest), origin.x + CHEST.x, origin.y + CHEST.y);
    canvas.ctx.drawImage(sprite(PIN_PAD_SPRITES.coins), origin.x + COINS.x, origin.y + COINS.y);
    this.drawBoxes(canvas, origin, pointer);
    drawExit(canvas, origin);
  }

  /** Returns whether the open pad covers the point, so clicks there don't reach the game view. */
  covers(view: Size, layout: ClientLayout, point: Point): boolean {
    const origin = padOrigin(view, layout);
    return this.openedOn !== null && within({ ...origin, width: PAD.width, height: PAD.height }, point);
  }

  /**
   * Returns the options under the point on the open pad: a digit's Select, which sends the PIN on the last digit, or
   * Exit. Returns null off the pad.
   */
  optionsAt(view: Size, layout: ClientLayout, point: Point): MenuOption[] | null {
    if (!this.covers(view, layout, point)) {
      return null;
    }
    const origin = padOrigin(view, layout);
    if (within({ ...EXIT, x: origin.x + EXIT.x, y: origin.y + EXIT.y }, point)) {
      return [{ action: EXIT.text, target: null, command: { type: "close-interface" } }];
    }
    const digit = this.digitAt(origin, point);
    if (digit === null || this.digits.length >= PIN_LENGTH) {
      return [];
    }
    const last = this.digits.length === PIN_LENGTH - 1;
    const command: Command | null = last ? { type: "enter-pin", pin: [...this.digits, digit].join("") } : null;
    return [{ action: "Select", target: null, command, act: () => this.enter(digit) }];
  }

  // enters a digit, and returns the PIN's command once it's the last
  private enter(digit: number): Command | null {
    if (this.digits.length >= PIN_LENGTH) {
      return null;
    }
    this.digits.push(digit);
    this.shuffle = shuffled(this.seed());
    return this.digits.length === PIN_LENGTH ? { type: "enter-pin", pin: this.digits.join("") } : null;
  }

  private drawHints(canvas: GuiCanvas, origin: Point): void {
    const quill = canvas.assets.fonts.quill8;
    HINTS.lefts.forEach((left, i) => {
      const hint = i < this.digits.length ? "*" : "?";
      const x = origin.x + left + ((HINTS.size - quill.width(hint)) >> 1);
      const y = quill.middleBaseline(origin.y + HINTS.top, HINTS.size);
      quill.draw(canvas.ctx, [{ text: hint, color: HINTS.color }], { x, y }, true);
    });
  }

  private drawBoxes(canvas: GuiCanvas, origin: Point, pointer: Point | null): void {
    const { ctx, assets } = canvas;
    const hovered = pointer === null ? null : this.digitAt(origin, pointer);
    const bold = assets.fonts.bold12;
    const submitted = this.digits.length >= PIN_LENGTH;
    BOXES.forEach((box, i) => {
      const at = { x: origin.x + box.x, y: origin.y + box.y };
      ctx.drawImage(assets.sprites.get(PIN_PAD_SPRITES.digit)!, at.x, at.y);
      const digit = this.shuffle.boxes.indexOf(i);
      if (submitted) {
        return;
      }
      if (digit === hovered) {
        ctx.fillStyle = `rgba(255, 255, 255, ${HOVER_ALPHA})`;
        ctx.fillRect(at.x, at.y, BOX_SIZE, BOX_SIZE);
        return;
      }
      const offset = this.shuffle.offsets[digit]!;
      const label = String(digit);
      const x = at.x + offset.x + ((DIGIT.width - bold.width(label)) >> 1);
      const y = bold.middleBaseline(at.y + offset.y, DIGIT.height);
      bold.draw(ctx, [{ text: label, color: DIGIT.color }], { x, y }, false);
    });
  }

  private digitAt(origin: Point, point: Point): number | null {
    const box = BOXES.findIndex((each) =>
      within({ x: origin.x + each.x, y: origin.y + each.y, width: BOX_SIZE, height: BOX_SIZE }, point),
    );
    return box === -1 ? null : this.shuffle.boxes.indexOf(box);
  }

  private seed(): number {
    return (this.openedOn ?? 0) * 31 + this.digits.length;
  }
}

// a line in the pad's bold font with its shadow, in a line's height from the top
function drawBold(canvas: GuiCanvas, text: string, at: Point, color: string): void {
  const bold = canvas.assets.fonts.bold12;
  bold.draw(canvas.ctx, [{ text, color }], { x: at.x, y: bold.middleBaseline(at.y, LINE_HEIGHT) }, true);
}

function drawExit(canvas: GuiCanvas, origin: Point): void {
  const quill = canvas.assets.fonts.quill8;
  tile(canvas, PIN_PAD_SPRITES.exit, { ...EXIT, x: origin.x + EXIT.x, y: origin.y + EXIT.y });
  const x = origin.x + EXIT.x + ((EXIT.width - quill.width(EXIT.text)) >> 1);
  const y = quill.middleBaseline(origin.y + EXIT.y + EXIT.textTop, EXIT.textHeight);
  quill.draw(canvas.ctx, [{ text: EXIT.text, color: EXIT.color }], { x, y }, true);
}

function padOrigin(view: Size, layout: ClientLayout): Point {
  const slot = mainModalOrigin(view, layout);
  return { x: slot.x + PAD.x, y: slot.y + PAD.y };
}

// the steel border's backing, corners, edges and divider (script 228, without its close button)
function drawSteelBorder(canvas: GuiCanvas, origin: Point): void {
  const { ctx, assets } = canvas;
  const sprites = PANEL_BORDER_SPRITES.steel;
  const { corner, edge, inset } = BORDER;
  const sideHeight = PAD.height - 2 * corner.height;
  const topWidth = PAD.width - 2 * corner.width;
  tile(canvas, PIN_PAD_SPRITES.backing, {
    x: origin.x + 1,
    y: origin.y + 1,
    width: PAD.width - 2,
    height: PAD.height - 2,
  });
  const right = origin.x + PAD.width - corner.width;
  const bottom = origin.y + PAD.height - corner.height;
  ctx.drawImage(assets.sprites.get(sprites.topLeft)!, origin.x, origin.y);
  ctx.drawImage(assets.sprites.get(sprites.topRight)!, right, origin.y);
  ctx.drawImage(assets.sprites.get(sprites.bottomLeft)!, origin.x, bottom);
  ctx.drawImage(assets.sprites.get(sprites.bottomRight)!, right, bottom);
  const sideTop = origin.y + corner.height;
  tile(canvas, sprites.left, { x: origin.x - inset, y: sideTop, width: edge, height: sideHeight });
  tile(canvas, sprites.right, { x: origin.x + PAD.width - edge + inset, y: sideTop, width: edge, height: sideHeight });
  tile(canvas, sprites.top, { x: origin.x + corner.width, y: origin.y - inset, width: topWidth, height: edge });
  const bottomTop = origin.y + PAD.height - edge + inset;
  tile(canvas, sprites.bottom, { x: origin.x + corner.width, y: bottomTop, width: topWidth, height: edge });
  const divider = {
    x: origin.x + 5,
    y: origin.y + BORDER.dividerTop,
    width: PAD.width - 10,
    height: BORDER.dividerHeight,
  };
  tile(canvas, PIN_PAD_SPRITES.divider, divider);
}

function tile(canvas: GuiCanvas, sprite: number, area: Rect): void {
  const { ctx, assets } = canvas;
  const image = assets.sprites.get(sprite)!;
  ctx.save();
  ctx.beginPath();
  ctx.rect(area.x, area.y, area.width, area.height);
  ctx.clip();
  for (let y = area.y; y < area.y + area.height; y += image.height) {
    for (let x = area.x; x < area.x + area.width; x += image.width) {
      ctx.drawImage(image, x, y);
    }
  }
  ctx.restore();
}

// the digit in each box and each digit's text offset, as script 653 deals them: 20 random swaps, then random offsets
function shuffled(seed: number): Shuffle {
  const rng = new Rng(seed);
  const boxes = Array.from({ length: 10 }, (_, i) => i);
  for (let i = 0; i < 20; i++) {
    const j = rng.nextInt(9);
    [boxes[9], boxes[j]] = [boxes[j]!, boxes[9]!];
  }
  const span = (size: number) => BOX_SIZE - size - DIGIT.margin;
  const offsets = boxes.map(() => ({
    x: DIGIT.margin + rng.nextInt(span(DIGIT.width) + 1),
    y: DIGIT.margin + rng.nextInt(span(DIGIT.height) + 1),
  }));
  return { boxes, offsets };
}

function within(rect: Rect, point: Point): boolean {
  return point.x >= rect.x && point.x < rect.x + rect.width && point.y >= rect.y && point.y < rect.y + rect.height;
}
