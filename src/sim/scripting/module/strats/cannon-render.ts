import type { HealerView, PlayerApi, Tile } from "../core/api";
import { chebyshev, sameTile, tile } from "../core/tile";

// W9 blue. Runners only target food with a player within render distance, so someone stays by the east cannon while
// the others lead rps to the horn of glory platform (user).

/** The 2nd attacker's call as it leads an rp to the platform, so the collector stays by the cannon to render. */
export const RP_ME_NEED_RENDER = "rp me, need render";
/** The collector's call as it leads an rp to the platform, so the 2nd attacker stays by the cannon to render. */
export const TWO_A_RENDER = "2a render";
/**
 * The tile the main attacker renders and capes from when no healer is lured onto it. Players by the cannon stay on y=32
 * or higher, in render distance of fresh runners that go west or east (user).
 */
export const MAIN_RENDER_TILE = tile(40, 32);
// the 30s, 36s and 42s, which the healer player rps after the restock
const RPS = [5, 6, 7];

/** Returns whether the main attacker stands on, or walks to, its render tile by the cannon. */
export function mainRenders(p: PlayerApi): boolean {
  const main = p.game.players("attacker").find(({ name }) => name === "main attacker");
  const on = (at: { x: number; y: number } | null) => at !== null && sameTile(at, MAIN_RENDER_TILE);
  return main !== undefined && (on(main.position) || on(main.destination));
}

/**
 * Returns whether the player may lead an rp away from the cannon: the main renders there, or the teammate's call for a
 * render didn't come first.
 */
export function mayLeaveCannon(p: PlayerApi, othersCall: string): boolean {
  return mainRenders(p) || !p.chatMessages.some(({ text }) => text === othersCall);
}

/** Returns whether the 2nd attacker and collector both called for a render or have a 30s, 36s or 42s lured onto them. */
export function bothLeadRps(p: PlayerApi): boolean {
  return needsRender(p, "2nd attacker", RP_ME_NEED_RENDER) && needsRender(p, "collector", TWO_A_RENDER);
}

function needsRender(p: PlayerApi, name: string, call: string): boolean {
  const seat = [...p.game.players("attacker"), ...p.game.players("collector")].find((each) => each.name === name);
  const luredOnto = (at: Tile) =>
    p.game.healers.some(
      ({ id, dying, target }) =>
        RPS.includes(id) && !dying && target?.kind === "player" && sameTile(target.position, at),
    );
  return p.chatMessages.some(({ text }) => text === call) || (seat !== undefined && luredOnto(seat.position));
}

// a healer on a teammate this far from the platform stays there for its rps
const HELD_AWAY = 10;

/**
 * Returns whether the healer is lured onto a teammate who doesn't bring it to the platform tile: whoever renders by the
 * cannon. The defender takes its healers to the platform, as does the main unless it renders.
 */
export function heldAwayFrom(p: PlayerApi, { target }: HealerView, platform: Tile): boolean {
  if (target?.kind !== "player") {
    return false;
  }
  const holder = [...p.game.players("attacker"), ...p.game.players("collector")].find(
    ({ position, name }) => sameTile(position, target.position) && (name !== "main attacker" || mainRenders(p)),
  );
  const toPlatform = (at: Tile | null) => at !== null && chebyshev(at, platform) <= HELD_AWAY;
  return holder !== undefined && !toPlatform(holder.position) && !toPlatform(holder.destination);
}

/** Returns whether the healer is lured onto the collector, e.g. one it holds at the cannon. */
export function onCollector(p: PlayerApi, { dying, target }: HealerView): boolean {
  const collector = p.game.players("collector")[0];
  return (
    !dying && target?.kind === "player" && collector !== undefined && sameTile(target.position, collector.position)
  );
}
