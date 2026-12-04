import type { Point } from "../../render/camera";
import type { Game } from "../../sim/game";
import type { Player } from "../../sim/player/player";
import type { GuiCanvas } from "../gui-canvas";

// the user's colors in place of the plugin's cyan, and the plugin's red for lost ticks
const COLORS = { count: "#ffff00", lastTick: "#00ff00", lost: "#ff0000" };
// the plugin counts lost ticks up to this many, then hides
const MAX_LOST_TICKS = 2;

/**
 * Returns Attack Timer's text after the tick: the ticks until the player's weapon is ready, counting down to 1, then
 * with lost ticks shown, "-1" and "-2" while no attack follows. Null before the player has attacked, or after that.
 */
export function attackTimerText(
  player: Player,
  ticks: number,
  showLostTicks: boolean,
): { readonly text: string; readonly color: string } | null {
  // a player who has never attacked is ready from tick 0
  if (player.attackReadyOn === 0) {
    return null;
  }
  const remaining = player.attackReadyOn - ticks;
  if (remaining > 0) {
    return countdown(remaining);
  }
  const lost = 1 - remaining;
  return showLostTicks && lost <= MAX_LOST_TICKS ? { text: `-${lost}`, color: COLORS.lost } : null;
}

/**
 * Returns the cannon shot timer's text after the tick: the ticks until the player can fire again, in Attack Timer's
 * colors. Null once they can.
 */
export function cannonShotTimerText(
  game: Game,
  player: Player,
): { readonly text: string; readonly color: string } | null {
  const shot = game.cannon.shots.filter(({ by }) => by === player).at(-1);
  // the shooter is stalled for the flight, so the next shot comes a tick after it lands
  const remaining = shot === undefined ? 0 : shot.landsOn + 1 - game.ticks;
  return remaining > 0 ? countdown(remaining) : null;
}

function countdown(remaining: number) {
  return { text: String(remaining), color: remaining === 1 ? COLORS.lastTick : COLORS.count };
}

/**
 * Draws the viewer's Attack Timer text above their head, as the plugin's default overhead position does: from the
 * point's left, on its baseline. The plugin's 15 point RuneScape font is drawn with the client's 12 point font.
 */
export function drawAttackTimer(
  { ctx, assets }: GuiCanvas,
  aboveHead: Point,
  timer: { readonly text: string; readonly color: string },
): void {
  assets.fonts.plain12.draw(ctx, [{ text: timer.text, color: timer.color }], {
    x: Math.round(aboveHead.x),
    y: Math.round(aboveHead.y),
  });
}
