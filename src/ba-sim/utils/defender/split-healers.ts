import type { DefenderApi, ScriptSteps } from "../../core/api";
import { sameTile } from "../../core/tile";
import { TICK } from "../../core/time";
import { livingHealer } from "../penance/last-seen";
import { follows } from "./east-relure";
import { bestExit, EAST_HOLD } from "./split-plan";

/**
 * Which healers a defender keeps apart east of the cannon.
 *
 * @category Luring healers
 */
export interface HealerSplit {
  /** The healers that still need food, which shouldn't share a tile with another. */
  readonly important: readonly number[];
  /** The latest time to arrive at the cannon, unless the walk alone takes longer. */
  readonly arriveBy: number;
  /** The latest time to keep holding (42,33) for the healer player to feed. */
  readonly holdUntil: number;
}

/**
 * Walks to the east cannon from the south so that the healers following the defender stop on different tiles, which
 * lets the healer player tell them apart. The defender pauses on the way so that the unimportant ones end up in the
 * cubby (42,31), out of the reds' splash, and the others stop on (43,33). If important ones would still share a tile or
 * end up in the cubby, it stands on (42,33) until they've eaten.
 *
 * @example
 * ```ts
 * yield* splitHealersEast(d, { important: [5, 6], arriveBy: 55.2, holdUntil: 58.2 });
 * ```
 *
 * @category Luring healers
 */
export function* splitHealersEast(d: DefenderApi, { important, arriveBy, holdUntil }: HealerSplit): ScriptSteps {
  // a healer can still target the defender on the way, which changes where the others should stop
  let exit = bestExit(d, important, arriveBy);
  while (!sameTile(d.me.position, exit.to)) {
    const going = d.me.destination ?? d.me.position;
    yield* sameTile(going, exit.click) ? d.wait() : d.startWalking(exit.click);
    exit = bestExit(d, important, arriveBy);
  }
  if (sameTile(exit.to, EAST_HOLD)) {
    d.note("held healers apart from the cannon's corner");
    yield* holdForFood(d, important, holdUntil);
  }
}

// stands on the hold until each important follower ate or left
function* holdForFood(d: DefenderApi, important: readonly number[], until: number): ScriptSteps {
  const foods = new Map(d.game.healers.map(({ id, foodsEaten }) => [id, foodsEaten]));
  const waiting = () =>
    important.some((id) => {
      const healer = livingHealer(d, id);
      return healer !== undefined && follows(d, healer) && healer.foodsEaten <= (foods.get(id) ?? 0);
    });
  yield* d.waitUntil(() => !waiting() || d.time >= until - TICK / 2, Infinity);
}
