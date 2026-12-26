import type { FrameRate } from "../../engine/frame-loop";
import type { ClientLayout } from "../../render/view";
import type { GuiCanvas } from "../gui-canvas";
import { LOGOUT_WIDTH } from "../tabs/side-panel-layout";

const COLORS = { free: "#ffff00", limited: "#ff0000" };
const RIGHT = 1;
// a pixel under the top, plus the height RuneLite takes from its small font's ascent and descent
const BASELINE = 11;

/** Draws FPS Control's frame rate, if any, in the view's top right corner. The modern layout's logout button moves it. */
export function drawFpsIndicator({ ctx, assets, view }: GuiCanvas, rate: FrameRate | null, layout: ClientLayout): void {
  if (rate === null) {
    return;
  }
  const { fps, limited } = rate;
  const font = assets.fonts.plain11;
  const text = `${fps} FPS`;
  const right = RIGHT + (layout === "modern" ? LOGOUT_WIDTH : 0);
  font.draw(ctx, [{ text, color: limited ? COLORS.limited : COLORS.free }], {
    x: view.width - font.width(text) - right,
    y: BASELINE,
  });
}
