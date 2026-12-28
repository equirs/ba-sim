import type { HealerView, PlayerApi, Tile } from "../../core/api";
import { chebyshev, sameTile, tile } from "../../core/tile";
import { heardChat } from "../../utils/calls/chat-calls";
import { luredOnto, luredOntoRole, luredTo } from "../../utils/penance/healer-targets";
import { isRp } from "./rps";

// W9 blue: runners only see food if someone is rendering them, so one person stays by the east cannon while others lead
// rps to the horn platform.

/**
 * 2a calls this when leading an rp to the platform, coll stays by the cannon to render. If coll has an rp too, main
 * renders instead.
 */
export const COLL_RENDER = "coll render";
/** Coll calls this when leading an rp to the platform, 2a stays by the cannon to render. */
export const TWO_A_RENDER = "2a render";
/**
 * Main renders and capes here if nobody is on them. Stay on y=32 or higher by the cannon to render fresh e and w
 * runners.
 */
export const MAIN_RENDER_TILE = tile(40, 32);

/** Returns whether main is on their render tile by the cannon, or walking to it. */
export function mainRenders(p: PlayerApi): boolean {
  const main = p.game.players("attacker").find(({ name }) => name === "main attacker");
  const on = (at: { x: number; y: number } | null) => at !== null && sameTile(at, MAIN_RENDER_TILE);
  return main !== undefined && (on(main.position) || on(main.destination));
}

/**
 * Returns whether you can lead an rp away from the cannon: main is rendering, or your teammate didn't call for a render
 * first.
 */
export function mayLeaveCannon(p: PlayerApi, othersCall: string): boolean {
  return mainRenders(p) || !heardChat(p, othersCall);
}

/**
 * Returns whether 2a and coll are both leading rps, either by calling for a render or by having a 30s, 36s or 42s on
 * them.
 */
export function bothLeadRps(p: PlayerApi): boolean {
  return needsRender(p, "2nd attacker", COLL_RENDER) && needsRender(p, "collector", TWO_A_RENDER);
}

function needsRender(p: PlayerApi, name: string, call: string): boolean {
  const seat = [...p.game.players("attacker"), ...p.game.players("collector")].find((each) => each.name === name);
  const rpOn = (at: Tile) => p.game.healers.some((healer) => isRp(p, healer) && luredOnto(p, healer, at));
  return heardChat(p, call) || (seat !== undefined && rpOn(seat.position));
}

// if a healer is on someone this far from the platform, it isn't coming
const HELD_AWAY = 10;

/**
 * Returns whether the healer is on someone who won't bring it to the platform, i.e. whoever is rendering by the cannon.
 * Def always brings theirs, main does unless they're rendering.
 */
export function heldAwayFrom(p: PlayerApi, healer: HealerView, platform: Tile): boolean {
  const on = luredTo(p, healer);
  if (on === null) {
    return false;
  }
  const holder = [...p.game.players("attacker"), ...p.game.players("collector")].find(
    ({ position, name }) => sameTile(position, on) && (name !== "main attacker" || mainRenders(p)),
  );
  const toPlatform = (at: Tile | null) => at !== null && chebyshev(at, platform) <= HELD_AWAY;
  return holder !== undefined && !toPlatform(holder.position) && !toPlatform(holder.destination);
}

/** Returns whether the healer is on coll, e.g. one they're holding at the cannon. */
export function onCollector(p: PlayerApi, healer: HealerView): boolean {
  return !healer.dying && luredOntoRole(p, healer, "collector");
}
