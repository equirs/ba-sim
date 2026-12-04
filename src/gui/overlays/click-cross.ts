import type { Point } from "../../render/camera";
import type { Command } from "../../sim/commands/commands";
import type { GuiCanvas } from "../gui-canvas";

// the client steps the cross every 100ms through four frames of each color, yellow first
const FRAME_MS = 100;
const FRAMES = 4;
// the cross is drawn centered on the click, from its sprite's top left
const HALF_SIZE = 8;

/** The client's click cross: yellow for walking and red for acting on something in the game view. */
export class ClickCross {
  private shown: { readonly point: Point; readonly firstFrame: number; readonly start: number } | null = null;

  /** Shows the cross where a command was clicked, unless the command is an interface click. */
  show(command: Command, point: Point, now: number): void {
    if (command.type === "walk" || command.type === "interact") {
      this.showAt(point, command.type === "interact", now);
    }
  }

  /** Shows the cross at the point: red for acting on something, else yellow. */
  showAt(point: Point, red: boolean, now: number): void {
    this.shown = { point, firstFrame: red ? FRAMES : 0, start: now };
  }

  draw({ ctx, assets }: GuiCanvas, now: number): void {
    if (this.shown === null) {
      return;
    }
    const frame = Math.floor((now - this.shown.start) / FRAME_MS);
    if (frame >= FRAMES) {
      this.shown = null;
      return;
    }
    const { point, firstFrame } = this.shown;
    ctx.drawImage(assets.frames.cross[firstFrame + frame]!, point.x - HALF_SIZE, point.y - HALF_SIZE);
  }
}
