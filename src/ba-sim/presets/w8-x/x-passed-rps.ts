import type { HealerApi, HealerView, ScriptSteps } from "../../core/api";
import { chebyshev } from "../../core/tile";
import { feedUpTo } from "../../utils/healer/healers";
import { follows } from "../../utils/defender/east-relure";
import { livingHealer } from "../../utils/penance/last-seen";
import { deathTickAfter, foodsToDieBy } from "../../utils/penance/reserves";
import { luredTo } from "../../utils/penance/healer-targets";

// 18s, 24s, 30s and 36s
const RPS = [3, 4, 5, 6];
const PASSING_REACH = 5;
// a walking healer only eats every 2 ticks, any more than this holds up the 54s's spam
const PASSING_FOODS = 3;
const FOLLOWER_FOODS = 5;
const PASSING_UNTIL = 57.0;

/**
 * Feed rps you pass on the way back from the restock, once each. If nobody has it lured it'll wander off (e.g. a 30s to
 * the west edge) and cost a lot more later.
 * Only feeds healers on you if they're listed as followers.
 */
export class PassedRps {
  readonly #fed = new Set<number>();

  /** `goal` is the tick the wave should end by, some rps will die by then without food. */
  constructor(
    private readonly goal: number,
    private readonly followers: readonly number[] = [],
  ) {}

  /** The rp in reach that poison kills last, if there is one. */
  next(h: HealerApi): HealerView | undefined {
    const death = (healer: HealerView) => deathTickAfter(healer, 0, h.game.tick);
    return RPS.map((id) => livingHealer(h, id))
      .filter((healer) => healer !== undefined)
      .filter((healer) => !this.#fed.has(healer.id) && this.#takes(h, healer))
      .filter((healer) => chebyshev(healer.position, h.me.position) <= PASSING_REACH && death(healer) > this.goal)
      .sort((a, b) => death(b) - death(a))[0];
  }

  #takes(h: HealerApi, healer: HealerView): boolean {
    return luredTo(h, healer) === null || (this.followers.includes(healer.id) && follows(h, healer));
  }

  /** Feed it enough to die by the goal, up to 3, or 5 if it's following you. */
  *feed(h: HealerApi, rp: HealerView): ScriptSteps {
    this.#fed.add(rp.id);
    h.note(`fed the healer #${rp.id} passed on the way back`);
    const most = this.followers.includes(rp.id) ? FOLLOWER_FOODS : PASSING_FOODS;
    yield* feedUpTo(h, rp.id, foodsToDieBy(rp, most, h.game.tick, this.goal), { deadline: PASSING_UNTIL });
  }
}
