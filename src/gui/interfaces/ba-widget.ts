import type { AttackStyle } from "../../sim/wave/calls";
import type { Game, Role } from "../../sim/game";
import { callToTell, heardCall, HORNS, isAttackStyle, type HornCall } from "../../sim/wave/horn-calls";
import { isPoisonFood, ITEM_NAMES, type PoisonFood } from "../../sim/items/items";
import type { Player } from "../../sim/player/player";
import { callTimerSeconds, waveSeconds } from "../../sim/wave/schedule";
import type { DisplayOptions } from "../../render/view";
import type { GuiCanvas } from "../gui-canvas";
import { SPRITES } from "../sprites";

// the role interface is against the right edge of the area left of the minimap
const MINIMAP_WIDTH = 211;
// how far the XP bar pushes the interface down, which puts the wave line's middle by the top of the HP orb's number
const XP_BAR_HEIGHT = 50;

/** The options the role interface draws with. */
export interface BaWidgetOptions extends Pick<DisplayOptions, "callAlwaysVisible" | "showWaveTimer" | "showCallTimer"> {
  /** Whether the XP drops' bar shows above the interface. */
  readonly xpDrops: boolean;
}

/** A row's icon and the top of each of its lines, in pixels from the interface's top-right. */
interface Row {
  readonly icon: number;
  readonly iconY: number;
  readonly lineYs: readonly number[];
}

// each role's wave, heard, call and partner rows (interfaces 485 to 488), the last of which can show
// the call countdown. The attacker's splits the heard style over two lines.
const ROWS: Readonly<Record<Role, readonly Row[]>> = {
  attacker: [
    { icon: SPRITES.waveIcon, iconY: 1, lineYs: [-9] },
    { icon: SPRITES.listenIcon, iconY: 28, lineYs: [10, 25] },
    { icon: SPRITES.callIcon, iconY: 56, lineYs: [45] },
    { icon: SPRITES.collectorHornIcon, iconY: 75, lineYs: [66] },
  ],
  collector: [
    { icon: SPRITES.waveIcon, iconY: 1, lineYs: [-9] },
    { icon: SPRITES.listenIcon, iconY: 24, lineYs: [11] },
    { icon: SPRITES.callIcon, iconY: 44, lineYs: [32] },
    { icon: SPRITES.attackerHornIcon, iconY: 64, lineYs: [54] },
  ],
  defender: [
    { icon: SPRITES.waveIcon, iconY: 1, lineYs: [-9] },
    { icon: SPRITES.listenIcon, iconY: 24, lineYs: [11] },
    { icon: SPRITES.callIcon, iconY: 46, lineYs: [33] },
    { icon: SPRITES.healerHornIcon, iconY: 66, lineYs: [56] },
  ],
  healer: [
    { icon: SPRITES.waveIcon, iconY: 0, lineYs: [-9] },
    { icon: SPRITES.listenIcon, iconY: 22, lineYs: [11] },
    { icon: SPRITES.callIcon, iconY: 46, lineYs: [34] },
    { icon: SPRITES.defenderHornIcon, iconY: 67, lineYs: [57] },
  ],
};
const ICON_RIGHT = 3;
const ICON_WIDTH = 17;
const TEXT_RIGHT = 24;
const TEXT_COLOR = "#ff981f";
const UNTOLD_COLOR = "#ffffff";
const CALL_ROW = 2;
// what the game shows before a call is made
const NO_CALL = "- - -";
const POISON_CALL_NAMES: Record<PoisonFood, string> = {
  "poisoned-tofu": "Pois. Tofu",
  "poisoned-worms": "Pois. Worms",
  "poisoned-meat": "Pois. Meat",
};

/**
 * Draws the role interface: the wave, what the partner told the player by horn, the player's own call and their
 * partner's role. As with the BA Minigame plugin, the wave timer follows the wave, and the call countdown takes the
 * place of the partner's role beside their horn. The own call stays white until the player tells it, which is how
 * players check they've called. The game's newer flash box behind it isn't drawn, since many players hide it. With
 * "Call always visible", the heard call shows the moment it changes and the own call never whitens. With XP drops on,
 * it is lower, where the XP bar pushes it in game.
 */
export function drawBaWidget(
  { ctx, assets, view }: GuiCanvas,
  { game, player, msSinceTick }: { readonly game: Game; readonly player: Player; readonly msSinceTick: number },
  { callAlwaysVisible, showWaveTimer, showCallTimer, xpDrops }: BaWidgetOptions,
): void {
  const right = view.width - MINIMAP_WIDTH;
  const top = xpDrops ? XP_BAR_HEIGHT : 0;
  const font = assets.fonts.barbarian;
  const role = game.roleOf(player);
  const heard = heardCall(game, player, callAlwaysVisible);
  const toTell = role === null ? null : callToTell(game, role);
  const untold = !callAlwaysVisible && toTell !== null && game.horns.toldBy(player) !== toTell;
  const rows = ROWS[role ?? "defender"];
  const texts = [
    [waveText(game, showWaveTimer)],
    heardLines(heard, rows[1]!.lineYs.length),
    [toTell === null ? NO_CALL : callName(toTell)],
    [showCallTimer ? countdown(callTimerSeconds(game.ticks, msSinceTick)) : partnerName(role)],
  ];
  rows.forEach((row, i) => {
    ctx.drawImage(assets.sprites.get(row.icon)!, right - ICON_RIGHT - ICON_WIDTH, top + row.iconY);
    const color = i === CALL_ROW && untold ? UNTOLD_COLOR : TEXT_COLOR;
    row.lineYs.forEach((lineY, line) => {
      const text = texts[i]![line]!;
      font.draw(ctx, [{ text, color }], { x: right - TEXT_RIGHT - font.width(text), y: top + lineY + font.ascent });
    });
  });
}

/** Returns the wave line, e.g. "Wave 7 / 75.0", or "Wave 7" without the timer. */
export function waveText({ options, ticks }: Game, timer: boolean): string {
  return timer ? `Wave ${options.wave} / ${waveSeconds(ticks).toFixed(1)}` : `Wave ${options.wave}`;
}

/** Returns the role whose calls the player hears, as the interface writes it, e.g. "Healer" for a defender. */
export function partnerName(role: Role | null): string {
  if (role === null) {
    return "";
  }
  const { partner } = HORNS[role];
  return partner.charAt(0).toUpperCase() + partner.slice(1);
}

// the heard call over the row's lines: a style splits after its first slash ("Controlled/" over "Bullet/Wind"), and
// before a call every line shows the dashes
function heardLines(heard: HornCall | null, lines: number): string[] {
  if (heard === null) {
    return Array.from({ length: lines }, () => NO_CALL);
  }
  const text = callName(heard);
  if (lines === 1) {
    return [text];
  }
  const split = text.indexOf("/") + 1;
  return [text.slice(0, split), text.slice(split)];
}

// the attacker's calls as the game writes them
const ATTACK_CALL_NAMES: Record<AttackStyle, string> = {
  controlled: "Controlled/Bullet/Wind",
  accurate: "Accurate/Field/Water",
  aggressive: "Aggressive/Blunt/Earth",
  defensive: "Defensive/Barbed/Fire",
};

// as RuneLite's plugin writes it, e.g. 00:26
function countdown(whole: number): string {
  return `${String(Math.floor(whole / 60)).padStart(2, "0")}:${String(whole % 60).padStart(2, "0")}`;
}

// a call as the interface writes it, heard or to tell, e.g. "Pois. Meat"
function callName(call: HornCall): string {
  if (isAttackStyle(call)) {
    return ATTACK_CALL_NAMES[call];
  }
  return isPoisonFood(call) ? POISON_CALL_NAMES[call] : ITEM_NAMES[call];
}
