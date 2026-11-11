import type { AttackStyle } from "../sim/calls";
import type { Game } from "../sim/game";
import { isPoisonFood, ITEM_NAMES, type ItemKind, type PoisonFood } from "../sim/items";
import type { Player } from "../sim/player";
import { callTimerSeconds, waveSeconds } from "../sim/schedule";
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
const POISON_CALL_NAMES: Record<PoisonFood, string> = {
  "poisoned-tofu": "Pois. Tofu",
  "poisoned-worms": "Pois. Worms",
  "poisoned-meat": "Pois. Meat",
};

/**
 * Draws the role interface: the wave, the food the partner called, the player's own call and the time until the
 * calls change. The wave timer and call countdown are what RuneLite's Barbarian Assault plugin adds. The sim makes
 * the partner calls itself, so the player's own call stays blank.
 */
export function drawBaWidget({ ctx, assets, view }: GuiCanvas, game: Game, player: Player, msSinceTick: number): void {
  const right = view.width - MINIMAP_WIDTH;
  const font = assets.fonts.barbarian;
  const texts = [
    `Wave ${game.options.wave} / ${waveSeconds(game.ticks).toFixed(1)}`,
    isAttacker(game, player) ? ATTACK_CALL_NAMES[game.attackCall] : listenText(game.calledFood(player)),
    NO_CALL,
    countdown(callTimerSeconds(game.ticks, msSinceTick)),
  ];
  ROWS.forEach((row, i) => {
    ctx.drawImage(assets.sprites.get(row.icon)!, right - ICON_RIGHT - ICON_WIDTH, row.iconY);
    const text = texts[i]!;
    font.draw(ctx, [{ text, color: TEXT_COLOR }], {
      x: right - TEXT_RIGHT - font.width(text),
      y: row.textY + font.ascent,
    });
  });
}

// the attacker's calls as the game writes them
const ATTACK_CALL_NAMES: Record<AttackStyle, string> = {
  controlled: "Controlled/Bullet/Wind",
  accurate: "Accurate/Field/Water",
  aggressive: "Aggressive/Blunt/Earth",
  defensive: "Defensive/Barbed/Fire",
};

function isAttacker(game: Game, player: Player): boolean {
  return game.participants.some((seat) => seat.player === player && seat.role === "attacker");
}

// as RuneLite's plugin writes it, e.g. 00:26
function countdown(whole: number): string {
  return `${String(Math.floor(whole / 60)).padStart(2, "0")}:${String(whole % 60).padStart(2, "0")}`;
}

function listenText(food: ItemKind | null): string {
  if (food === null) {
    return NO_CALL;
  }
  return isPoisonFood(food) ? POISON_CALL_NAMES[food] : ITEM_NAMES[food];
}
