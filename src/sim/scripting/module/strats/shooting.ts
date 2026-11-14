import type { EggAim, EggColor, PlayerApi, ScriptSteps, Tile } from "../core/api";
import { sameTile } from "../core/tile";
import { WEST_CANNON } from "../tiles";

/** Returns the color of egg to fire: red if any are loaded, else green, else none. */
export function loadedEgg({ game }: PlayerApi): EggColor | null {
  if (game.eggsLoaded("red") > 0) {
    return "red";
  }
  return game.eggsLoaded("green") > 0 ? "green" : null;
}

/**
 * Returns whether a click sent now lands during the scroller's stall. A stall holds the egg count, so a shot then leaves
 * the eggs loaded. A shot after it would dismiss an interface holding the wave end check, so teams stop before it ends.
 */
export function clickLandsInStall({ game }: PlayerApi): boolean {
  return game.stallEndsOn !== null && game.tick + 1 < game.stallEndsOn;
}

function healerAlive({ game }: PlayerApi): boolean {
  return game.healers.some(({ dying }) => !dying);
}

/** Waits for the scroller's stall, then shoots the healers until it is about to end. */
export function* shootDuringStall(p: PlayerApi, launcher: Tile): ScriptSteps {
  yield* p.waitUntil(() => clickLandsInStall(p) || !healerAlive(p), Infinity);
  while (clickLandsInStall(p) && healerAlive(p)) {
    const egg = loadedEgg(p);
    if (egg === null) {
      return;
    }
    yield* p.shoot(launcher, egg, "healer");
  }
}

/**
 * Fires from the open launcher each tick until a shot goes off or the launcher closes, e.g. while eggs just loaded
 * aren't ready or nothing is in range.
 */
export function* fireWhenReady(p: PlayerApi, egg: EggColor, at: EggAim): ScriptSteps {
  while (p.me.idle && p.me.launcherOpen) {
    yield* p.send(p.clicks.fire(egg, at));
  }
}

/**
 * Returns whether the defender is off the west cannon tile, read at 34.8: one that reaches it later opens the launcher
 * after 36.0 and shoots a tick late. Stands in for the defender calling it in chat.
 */
export function defenderLateToWestCannon({ game }: PlayerApi): boolean {
  const [defender] = game.players("defender");
  return defender !== undefined && !sameTile(defender.position, WEST_CANNON);
}
