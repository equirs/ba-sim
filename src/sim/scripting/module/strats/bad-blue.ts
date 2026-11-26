import type { EggColor, HealerView, PlayerApi, ScriptSteps } from "../core/api";
import { sameTile, tile } from "../core/tile";
import { EAST_LAUNCHER } from "../tiles";
import { healersOut } from "./wave-end";
import { launcherTarget } from "./cannon-cues";
import { outlivesPoison } from "./poison";
import { followsMe } from "./natural-ends";

// W9 bad blue: neither of the first two egg calls is blue, or the blue makes no zombie. The 8th healer spawns, so the
// team brings healers to the east cannon instead of the horn, the 12s dies before the 66.0 spawn check, and the wave
// ends around 84.0 (user).

/** The collector's call when neither of the first two egg calls is blue. */
export const NO_BLUE = "no b";
/** The collector's call when the blue makes no zombie. */
export const BAD_BLUE = "bad";

/** Returns whether the collector called a bad blue wave in friends chat, which capitalizes the first letter. */
export function badBlue(p: PlayerApi): boolean {
  const called = (text: string) => [NO_BLUE, BAD_BLUE].includes(text.toLowerCase());
  return p.chatMessages.some(({ role, text }) => role === "collector" && called(text));
}

/** Where the collector, defender and 2nd attacker stand by the east launcher, with healers lured onto them (user). */
export const LAUNCHER_STAND = tile(40, 33);

// a healer lured onto a player on the stand stops north of the cannon, from this row on, nearer the launcher than the 8th
const NORTH_OF_CANNON = 35;
// down the east side, where the player leads its healers before walking into the crevice (recordings)
const EAST_PULL = tile(43, 28);
// the most ticks the player waits there for its healers to come down
const PULL_WAIT = 8;

// whether the healer lured onto the player would stop north of the cannon, where the reds meant for the 8th hit it
function inTheEighthsWay(p: PlayerApi, healer: HealerView): boolean {
  const eighth = healer.id === p.game.healersTotal;
  return !healer.dying && !healer.zombie && !eighth && followsMe(p, healer) && healer.position.y >= NORTH_OF_CANNON;
}

/**
 * Walks to the launcher stand. With healers lured onto the player north of the cannon, it first leads them down the
 * east side, so they stop in the pocket (42,31) or on the east side (43,33) and leave the north side to the 8th (user).
 */
export function* toTheLauncherStand(p: PlayerApi): ScriptSteps {
  const inTheWay = () => p.game.healers.some((healer) => inTheEighthsWay(p, healer));
  if (inTheWay()) {
    p.note("pulls healers east");
    yield* p.walkTo(EAST_PULL);
    const until = p.game.tick + PULL_WAIT;
    yield* p.waitUntil(() => !inTheWay() || p.game.tick >= until);
  }
  yield* p.walkTo(LAUNCHER_STAND);
}

/** Holds the launcher stand until the time, pulling healers that come onto the player north of the cannon east again. */
export function* holdTheStand(p: PlayerApi, until: number): ScriptSteps {
  for (;;) {
    const done = () => p.time >= until || p.game.healers.some((healer) => inTheEighthsWay(p, healer));
    yield* p.waitUntil(done, Infinity);
    if (p.time >= until) {
      return;
    }
    yield* toTheLauncherStand(p);
  }
}

/** The main capes once the 8th healer spawns at 66.0, and the reds fire during its stall. */
export const CAPE_FROM = 66.6;
/** The end the reds aim for, 84.0 (tick 140). */
export const BAD_BLUE_END = 140;

/** Returns whether every healer of the wave has spawned, the 8th too. */
export function lastHealerOut(p: PlayerApi): boolean {
  return healersOut(p) >= p.game.healersTotal;
}

/** Returns whether the main attacker stands on, or walks to, one of the tiles. */
export function mainOn(p: PlayerApi, tiles: readonly { x: number; y: number }[]): boolean {
  const main = p.game.players("attacker").find(({ name }) => name === "main attacker");
  const on = (at: { x: number; y: number } | null) => at !== null && tiles.some((each) => sameTile(each, at));
  return main !== undefined && (on(main.position) || on(main.destination));
}

const DAMAGING_EGGS: readonly EggColor[] = ["red", "green"];

/**
 * Fires the loaded eggs at the healer nearest the east launcher during the main's cape stall, which no shot can break
 * (recordings: from 67.2), while that healer's poison won't kill it by the goal tick. With the other healers pulled off
 * the cannon's north side, that's the 8th once it comes (user). A shot during the forcing after the stall would break
 * the interface holding the wave end check.
 */
export function* shootDuringCape(p: PlayerApi, goal: number): ScriptSteps {
  const loaded = () => DAMAGING_EGGS.find((color) => p.game.eggsLoaded(color) > 0);
  // a shot clicked now fires next tick
  const stalled = () => (p.game.stallEndsOn ?? 0) > p.game.tick + 1;
  yield* p.waitUntil(() => p.time >= CAPE_FROM && stalled(), Infinity);
  for (;;) {
    const color = loaded();
    const living = p.game.healers.some(({ dying }) => !dying);
    if (color === undefined || !living || !stalled()) {
      return;
    }
    // an egg on a healer that dies by the goal anyway is wasted
    const target = launcherTarget(p, EAST_LAUNCHER);
    const needs = target !== undefined && outlivesPoison(target, p.game.tick, goal);
    yield* needs ? p.shoot(EAST_LAUNCHER, color, "healer") : p.wait();
  }
}
