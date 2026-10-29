import type { Game } from "../sim/game";
import { ITEM_NAMES } from "../sim/items";
import { ticksUntilCallChange, waveSeconds } from "../sim/schedule";
import type { GuiCanvas } from "./gui-canvas";
import { SPRITES } from "./sprites";

// the defender's interface (487) sits against the right edge of the area left of the minimap
const MINIMAP_WIDTH = 211;
// each row's icon and the top of its text, in pixels from the interface's top-right; text ends against TEXT_RIGHT
const ROWS = [
  { icon: SPRITES.waveIcon, iconY: 1, textY: -9 },
  { icon: SPRITES.listenIcon, iconY: 24, textY: 11 },
  { icon: SPRITES.callIcon, iconY: 46, textY: 33 },
  { icon: SPRITES.timerIcon, iconY: 66, textY: 56 },
] as const;
const ICON_RIGHT = 3;
const ICON_WIDTH = 17;
const TEXT_RIGHT = 24;
const TEXT_COLOR = "#ff981f";
// what the game shows before a call is made
const NO_CALL = "- - -";

/**
 * Draws the defender's interface: the wave, the food the healer called, the defender's own call and the time until
 * the calls change. The wave timer and call countdown are what RuneLite's Barbarian Assault plugin adds. The sim has
 * no healer to call, so the defender's own call stays blank.
 */
export function drawBaWidget({ ctx, assets, view }: GuiCanvas, game: Game): void {
  const right = view.width - MINIMAP_WIDTH;
  const font = assets.fonts.barbarian;
  const texts = [
    `Wave ${game.options.wave} / ${waveSeconds(game.ticks).toFixed(1)}`,
    ITEM_NAMES[game.call],
    NO_CALL,
    countdown(ticksUntilCallChange(game.ticks)),
  ];
  ROWS.forEach((row, i) => {
    ctx.drawImage(assets.sprites.get(row.icon)!, right - ICON_RIGHT - ICON_WIDTH, row.iconY);
    const text = texts[i]!;
    font.draw(ctx, [{ text, color: TEXT_COLOR }], { x: right - TEXT_RIGHT - font.width(text), y: row.textY + font.ascent });
  });
}

// the whole seconds in the ticks as RuneLite's plugin writes them, e.g. 00:26; integer math keeps 35 ticks at 21s
function countdown(ticks: number): string {
  const whole = Math.floor((ticks * 6) / 10);
  return `${String(Math.floor(whole / 60)).padStart(2, "0")}:${String(whole % 60).padStart(2, "0")}`;
}
