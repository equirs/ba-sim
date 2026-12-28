import type { HealerView, PlayerApi } from "../../core/api";
import { chebyshev, tile } from "../../core/tile";
import { outlivesPoison } from "../penance/poison";
import { TICK } from "../../core/time";
import { livingHealer } from "../penance/last-seen";
import { heardChat } from "../calls/chat-calls";
import { luredTo } from "../penance/healer-targets";

// a healer this far from the healer player and the east side with no player to follow has gone narnia
const NARNIA_RANGE = 15;
// where the healer player works, between the trap and the east cannon, leaving only to restock
const EAST_SIDE = tile(43, 36);
const NARNIA = "narnia";

// x = 30 and west, far from the east side where the healer player works
const NARNIA_X = 30;

/**
 * Returns whether the living healer with the spawn order has roamed far to the west, e.g. a 24s that went narnia.
 *
 * @category Narnias and runner heals
 */
export function inNarnia(p: PlayerApi, id: number): boolean {
  const healer = livingHealer(p, id);
  return healer !== undefined && healer.position.x <= NARNIA_X;
}

/** Returns what calls refer to the healer by, which is its spawn time, e.g. "6s". */
export function spawnName({ spawnedOn }: HealerView): string {
  return `${Math.round(spawnedOn * TICK)}s`;
}

/**
 * Returns the healers that have eaten but need another food, since poison won't kill them by the tick, and that
 * wandered far from the healer player and the east side with no player to follow. These usually mean the wave ends
 * late.
 *
 * @category Narnias and runner heals
 */
export function narniaRps(p: PlayerApi, byTick: number): HealerView[] {
  const healerPlayer = p.game.players("healer")[0];
  if (healerPlayer === undefined) {
    return [];
  }
  return p.game.healers.filter(
    (healer) =>
      !healer.dying &&
      healer.foodsEaten > 0 &&
      luredTo(p, healer) === null &&
      chebyshev(healer.position, healerPlayer.position) > NARNIA_RANGE &&
      chebyshev(healer.position, EAST_SIDE) > NARNIA_RANGE &&
      outlivesPoison(healer, p.game.tick, byTick),
  );
}

/**
 * Returns a check to run every tick, which types "<spawn> narnia" once for each healer that goes narnia, e.g. "6s
 * narnia", as a heads up for the team.
 *
 * @example
 * ```ts
 * yield* eachTick(callNarnias(d, waveTick(75.0)), d.walkTo(tile(30, 30)));
 * ```
 *
 * @category Narnias and runner heals
 */
export function callNarnias(p: PlayerApi, byTick: number): () => void {
  const called = new Set<number>();
  return () => {
    for (const healer of narniaRps(p, byTick).filter(({ id }) => !called.has(id))) {
      called.add(healer.id);
      p.chat(`${spawnName(healer)} ${NARNIA}`);
    }
  };
}

/**
 * Returns whether the healer player called a narnia rp.
 *
 * @category Narnias and runner heals
 */
export function narniaCalled(p: PlayerApi): boolean {
  return heardChat(p, new RegExp(` ${NARNIA}$`, "i"), { role: "healer" });
}
