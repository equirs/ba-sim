import type { ActorAnchor } from "../render/view";
import type { GameMessage } from "../sim/game";
import type { Player } from "../sim/player";
import type { GuiCanvas } from "./gui-canvas";

const CYCLES_PER_TICK = 30;
// the client shows a player's chat over their head for 150 client cycles, in yellow
const CHAT_CYCLES = 150;
const CHAT_COLOR = "#ffff00";

/** Draws each player's latest public chat over their head while it lasts, at a time in ticks. */
export function drawOverheadChat(
  { ctx, assets }: GuiCanvas,
  anchors: ReadonlyMap<Player, ActorAnchor>,
  messages: readonly GameMessage[],
  ticks: number,
): void {
  const font = assets.fonts.bold12;
  anchors.forEach((anchor, player) => {
    const said = messages.filter((message) => message.from === player && message.tick <= ticks).at(-1);
    if (said !== undefined && (ticks - said.tick) * CYCLES_PER_TICK < CHAT_CYCLES) {
      const x = anchor.head.x - Math.floor(font.width(said.text) / 2);
      font.draw(ctx, [{ text: said.text, color: CHAT_COLOR }], { x, y: anchor.head.y });
    }
  });
}
