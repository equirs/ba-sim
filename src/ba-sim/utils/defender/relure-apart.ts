import type { DefenderApi, HealerView, ScriptSteps } from "../../core/api";
import { sameTile, tile } from "../../core/tile";
import { TICK } from "../../core/time";
import { penanceStep } from "../movement/moving";
import { livingHealer } from "../penance/last-seen";
import { deathTick, poisonEstimate } from "../penance/poison";
import { follows, hideFromLastHealer, lastHealerDue } from "./east-relure";
import { lastHealerOut } from "../penance/spawn-timing";
import { splitHealersEast, type HealerSplit } from "./split-healers";
import { besideNearest, bestExit } from "./split-plan";

/**
 * How a defender beside the trap relures the healers that reds are needed for, each onto its own tile.
 *
 * @category Luring healers
 */
export interface ApartRelure extends HealerSplit {
  /** The latest time the defender leaves the wait tile. */
  readonly leaveBy: number;
  /** The latest time to step out to lose an unimportant healer. One lost later targets the main by the cannon. */
  readonly shedUntil: number;
}

// followers stop on (46,35) and can't spray until the defender steps out beside them
const WAIT_TILE = tile(47, 34);
const STEP_OUT = tile(46, 34);
// once an important healer is this close, an unimportant one would soon share its tile
const COMING = 8;
// an unimportant healer that's eaten fewer foods than this would outlive the wave's end if lost
const FOODS = 2;
// a healer that poison kills this soon isn't worth stepping out for
const DIES_WITHIN = 10.0;

/**
 * Waits on (47,34) for the important healers. Steps out to (46,34) to let an unimportant one spray the defender before
 * it shares their tile. Leaves for the cannon once one important healer trails the other, so they stop on different
 * tiles, or at the latest time. Hides from the last healer instead if it's early.
 *
 * @category Luring healers
 */
export function* relureApart(d: DefenderApi, plan: ApartRelure): ScriptSteps {
  const { important, arriveBy } = plan;
  const hides = () => lastHealerOut(d) || lastHealerDue(d);
  yield* d.waitUntil(() => sameTile(d.me.position, WAIT_TILE) || hides(), Infinity);
  const allFollow = () => important.every((id) => followerIn(d, id) !== undefined);
  const parts = () => allFollow() && !sameTile(bestExit(d, important, arriveBy).click, d.me.position);
  while (!hides() && d.time < plan.leaveBy - TICK / 2 && !parts()) {
    if (d.time <= plan.shedUntil + TICK / 2 && shedsUnimportant(d, important)) {
      d.note("lost a healer beside the trap");
      yield* d.startWalking(STEP_OUT);
      yield* d.startWalking(WAIT_TILE);
    } else {
      yield* d.wait();
    }
  }
  if (hides()) {
    yield* hideFromLastHealer(d);
  } else {
    yield* splitHealersEast(d, plan);
  }
}

function followerIn(d: DefenderApi, id: number): HealerView | undefined {
  const healer = livingHealer(d, id);
  return healer !== undefined && follows(d, healer) ? healer : undefined;
}

// whether stepping out gets the defender sprayed by unimportant healers only, with an important one on its way
function shedsUnimportant(d: DefenderApi, important: readonly number[]): boolean {
  const coming = important.some((id) => {
    const healer = followerIn(d, id);
    return (
      healer !== undefined && healer.position.x >= WAIT_TILE.x - COMING && healer.position.y <= WAIT_TILE.y + COMING
    );
  });
  const sprayers = d.game.healers.filter((healer) => !healer.dying && follows(d, healer) && spraysStepOut(d, healer));
  const worthIt = sprayers.some(
    (healer) => deathTick(poisonEstimate(healer), d.game.tick) > d.game.tick + DIES_WITHIN / TICK,
  );
  return coming && worthIt && sprayers.every(({ id, foodsEaten }) => !important.includes(id) && foodsEaten >= FOODS);
}

// Whether the healer would spray a defender that steps out now. It first steps once toward the wait tile, then sprays
// before or after its next step.
function spraysStepOut(d: DefenderApi, { position }: HealerView): boolean {
  const beside = ({ x, y }: { x: number; y: number }) => Math.abs(x - STEP_OUT.x) + Math.abs(y - STEP_OUT.y) === 1;
  const first = penanceStep(d, position, besideNearest(position, d.me.position));
  return beside(first) || beside(penanceStep(d, first, besideNearest(first, STEP_OUT)));
}
