import type { HealerApi, ScriptSteps, Tile } from "../../core/api";
import { chebyshev, sameTile } from "../../core/tile";
import { HEALER_SPAWN } from "../../tiles";
import { hasDied, lookWhereLastSeen } from "../penance/last-seen";
import { outlivesPoison } from "../penance/poison";
import { healersOutOfView } from "../wave-end/wave-end";
import { feedUpTo } from "./healers";
import { hearOrGuessPoison, POISON_FOODS } from "../calls/unheard-calls";

// what one dispenser take hands out
const TAKE = 5;
// about a dispenser trip and back, which a healer dying on its poison sooner isn't worth
const TRIP_TICKS = 40;
// how close to the healer spawn counts as having looked there
const SPAWN_LOOKED = 3;

/**
 * Feeds the healers left once the script's plan is done, so the wave ends: the nearest in view first. Out of the called
 * food, it takes each poison food it runs low on, so a call change needs no second trip. It doesn't when poison kills
 * the healers in view before a trip could matter. One out of view is looked for where it was last seen, else by the
 * healer spawn it roams around, else by the farthest teammate.
 *
 * @category Last foods
 */
export function* finishHealers(h: HealerApi): ScriptSteps {
  while (h.game.healersToSpawn > 0 || h.game.healersOut > h.game.healersKilled) {
    const tick = h.game.tick;
    const call = yield* hearOrGuessPoison(h);
    const living = h.game.healers.filter(({ dying }) => !dying);
    const [nearest] = living.sort(
      (p, q) => chebyshev(p.position, h.me.position) - chebyshev(q.position, h.me.position),
    );
    if (nearest === undefined && !healersOutOfView(h)) {
      yield* h.wait();
    } else if (h.me.count(call) === 0 && !worthATrip(h)) {
      yield* h.wait();
    } else if (h.me.count(call) === 0) {
      for (const food of POISON_FOODS.filter((kind) => h.me.count(kind) < TAKE)) {
        yield* h.takePoison(food);
      }
    } else if (nearest !== undefined) {
      yield* feedUpTo(h, nearest.id, 1);
    } else {
      yield* searchStep(h);
    }
    if (h.game.tick === tick) {
      yield* h.wait();
    }
  }
}

function worthATrip(h: HealerApi): boolean {
  const now = h.game.tick;
  return healersOutOfView(h) || h.game.healers.some((healer) => outlivesPoison(healer, now, now + TRIP_TICKS));
}

function* searchStep(h: HealerApi): ScriptSteps {
  const lead = Array.from({ length: h.game.healersOut }, (_, i) => i + 1)
    .filter((id) => !hasDied(h, id))
    .sort((p, q) => (h.game.lastSeenHealer(q)?.seenOn ?? -1) - (h.game.lastSeenHealer(p)?.seenOn ?? -1))[0];
  if (lead !== undefined && h.game.lastSeenHealer(lead) !== undefined) {
    return yield* lookWhereLastSeen(h, lead);
  }
  const to = searchTile(h);
  const heading = sameTile(h.me.destination ?? h.me.position, to);
  yield* heading ? h.wait() : h.send(h.clicks.walk(to));
}

function searchTile(h: HealerApi): Tile {
  if (chebyshev(h.me.position, HEALER_SPAWN) > SPAWN_LOOKED) {
    return HEALER_SPAWN;
  }
  const others = h.game.players("defender").concat(h.game.players("collector"), h.game.players("attacker"));
  const [farthest] = others.sort((p, q) => chebyshev(q.position, h.me.position) - chebyshev(p.position, h.me.position));
  return farthest?.position ?? HEALER_SPAWN;
}
