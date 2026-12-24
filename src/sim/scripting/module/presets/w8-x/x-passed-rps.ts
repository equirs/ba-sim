import type { HealerApi, HealerView, ScriptSteps } from "../../core/api";
import { chebyshev } from "../../core/tile";
import { feedUpTo } from "../../utils/healer/healers";
import { follows } from "../../utils/defender/east-relure";
import { livingHealer } from "../../utils/penance/last-seen";
import { deathAfter, foodsToDieBy } from "../../utils/penance/reserves";

// the 18s, 24s, 30s and 36s
const RPS = [3, 4, 5, 6];
const PASSING_REACH = 5;
// a walking healer takes a food every 2 ticks, and more would hold up the 54s's spam
const PASSING_FOODS = 3;
const FOLLOWER_FOODS = 5;
const PASSING_UNTIL = 57.0;

/**
 * Feeds the rps a W8 X healer player passes on the way back from the restock, once each. One that follows no player
 * walks on, e.g. a 30s to the west edge, and costs the wave far more later. Ones that follow the player only get fed
 * when named as followers.
 */
export class PassedRps {
  readonly #fed = new Set<number>();

  /** Takes the tick the wave should end by, since poison kills some rps by then without food. */
  constructor(
    private readonly goal: number,
    private readonly followers: readonly number[] = [],
  ) {}

  /** Returns the rp in reach that poison kills last, or undefined. */
  next(h: HealerApi): HealerView | undefined {
    const death = (healer: HealerView) => deathAfter(healer, 0, h.game.tick);
    return RPS.map((id) => livingHealer(h, id))
      .filter((healer) => healer !== undefined)
      .filter((healer) => !this.#fed.has(healer.id) && this.#takes(h, healer))
      .filter((healer) => chebyshev(healer.position, h.me.position) <= PASSING_REACH && death(healer) > this.goal)
      .sort((a, b) => death(b) - death(a))[0];
  }

  #takes(h: HealerApi, healer: HealerView): boolean {
    return healer.target?.kind !== "player" || (this.followers.includes(healer.id) && follows(h, healer));
  }

  /** Feeds the rp as many foods as it needs to die by the goal, up to 3, or 5 for a follower. */
  *feed(h: HealerApi, rp: HealerView): ScriptSteps {
    this.#fed.add(rp.id);
    h.note(`fed the healer #${rp.id} passed on the way back`);
    const most = this.followers.includes(rp.id) ? FOLLOWER_FOODS : PASSING_FOODS;
    yield* feedUpTo(h, rp.id, foodsToDieBy(rp, most, h.game.tick, this.goal), { deadline: PASSING_UNTIL });
  }
}
