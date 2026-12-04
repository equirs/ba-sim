import type { ActorAnchor } from "../../render/view";
import type { GameMessage } from "../../sim/game";
import type { Player } from "../../sim/player/player";
import type { GuiCanvas } from "../gui-canvas";

const CYCLES_PER_TICK = 30;
// the client shows a player's chat over their head for 150 client cycles, in yellow
const CHAT_CYCLES = 150;
const CHAT_COLOR = "#ffff00";
// the client puts the text's baseline this far below the top of the model
const BELOW_TOP = 2;
// how close two texts may come before the later one moves up
const MARGIN = 2;

/** A text's place: its center and baseline, half its width, and its font's ascent. */
export interface OverheadText {
  readonly x: number;
  readonly y: number;
  readonly halfWidth: number;
  readonly ascent: number;
}

/**
 * Returns each text's baseline once texts that would clash move up, as the client lays them out (`bz.ac`): in order,
 * each moves up to sit on top of any earlier one it overlaps, until it overlaps none.
 */
export function stackOverheadText(texts: readonly OverheadText[]): number[] {
  const placed: OverheadText[] = [];
  for (const text of texts) {
    let y = text.y;
    // a move only ever goes up, so a pass that leaves y alone moved nothing
    for (let next = pass(text, y, placed); next !== y; next = pass(text, y, placed)) {
      y = next;
    }
    placed.push({ ...text, y });
  }
  return placed.map((text) => text.y);
}

// one pass over the earlier texts, moving up onto each the text clashes with at its baseline so far
function pass(text: OverheadText, from: number, placed: readonly OverheadText[]): number {
  let y = from;
  for (const other of placed) {
    const otherTop = other.y - other.ascent;
    const overlapsY = y + MARGIN > otherTop && y - text.ascent < other.y + MARGIN && otherTop < y;
    const overlapsX =
      text.x - text.halfWidth < other.x + other.halfWidth && text.x + text.halfWidth > other.x - other.halfWidth;
    if (overlapsY && overlapsX) {
      y = otherTop;
    }
  }
  return y;
}

/**
 * Draws each player's latest public chat over their head while it lasts, at a time in ticks. The client lays out other
 * players' text first and the viewer's last, so the viewer's moves when they clash.
 */
export function drawOverheadChat(
  { ctx, assets }: GuiCanvas,
  anchors: ReadonlyMap<Player, ActorAnchor>,
  {
    messages,
    viewer,
    ticks,
  }: { readonly messages: readonly GameMessage[]; readonly viewer: Player; readonly ticks: number },
): void {
  const font = assets.fonts.bold12;
  const players = [...anchors.keys()].sort((a, b) => Number(a === viewer) - Number(b === viewer));
  const shown = players.flatMap((player) => {
    const said = messages
      .filter(({ from, channel, tick }) => from === player && channel !== "friends" && tick <= ticks)
      .at(-1);
    const anchor = anchors.get(player)!;
    const showing = said !== undefined && (ticks - said.tick) * CYCLES_PER_TICK < CHAT_CYCLES;
    // the client lays text out on whole pixels, and a fractional pen garbles the unsmoothed glyphs
    const at = { x: Math.round(anchor.top.x), y: Math.round(anchor.top.y) + BELOW_TOP };
    return showing ? [{ text: said.text, ...at }] : [];
  });
  const halfWidth = (text: string) => Math.floor(font.width(text) / 2);
  const baselines = stackOverheadText(
    shown.map(({ text, x, y }) => ({ x, y, halfWidth: halfWidth(text), ascent: font.ascent })),
  );
  shown.forEach(({ text, x }, i) => {
    font.draw(ctx, [{ text, color: CHAT_COLOR }], { x: x - halfWidth(text), y: baselines[i]! });
  });
}
