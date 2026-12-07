import type { HealerApi, HealerView, ScriptSteps } from "../../core/api";
import { chebyshev, sameTile, tile } from "../../core/tile";
import { TICK } from "../../core/time";
import { WEST_LAUNCHER } from "../../tiles";
import { feedFromTile } from "../healer/tile-feeding";
import { feedUpTo } from "../healer/healers";
import { deathTick, poisonEstimate } from "../penance/poison";
import { foodsEaten, hasDied, livingHealer } from "../penance/last-seen";

// W10 X. The healer player's spam of the 42s, 48s and 54s by the west cannon after the restock.

const FORTY_TWO = 5;
const FIFTY_FOUR = 7;
// the reserves' foods in the code
const CODE_FOODS: Readonly<Record<number, number>> = { 5: 8, 6: 8, 7: 10 };
// beside the 42s's spot by the main on the ramp, out of the healer spawn's sight (recording)
const BY_THE_CANNON = tile(24, 31);
// the 54s picks a target a tick after it spawns, and the player stays out of the spawn's sight until then
const FIFTY_FOUR_PICKED = 54.6;
// a fresh reserve walking in this close gets a click, which moves the player in to spam it (user)
const MOVE_IN_REACH = 3;
// healers this close to the launcher are in the spam
const AT_THE_CANNON = 5;
// the code foods a spammed reserve may go without when another would outlive it (user's recording: 8 of the 54s's 10)
const SPARED_FOODS = 2;
// a fresh spawn picks a target a tick after it spawns
const PICK_TICKS = 2;
// the team's heads up that a reserve missed 42, 48 or 54, so the last spawns at 60.0 (user)
const SIXTY_SPAWN_CALL = "60sp";

/**
 * Waits by the cannon for the 42s to come beside and spams the reserves as they come in (user). A fresh 48s or 54s
 * walking in within 3 tiles gets a food at once, which moves the player in, and then the code's foods. Between them, and
 * after, each food goes to the healer at the cannon that poison kills last. The player stays out of the spawn's sight
 * until the 54s picks the defender, and calls "60sp" when a reserve missed its spawn. Returns once no healer at the
 * cannon needs food and every reserve is out.
 */
export function* spamTenReserves(h: HealerApi): ScriptSteps {
  yield* h.walkTo(BY_THE_CANNON);
  // one that settles off the player, e.g. north of the launcher, or follows no one, gets fed where it is
  const offTheTile = () => notComing(h, FORTY_TWO) || hasDied(h, FORTY_TWO) || settledAway(h, FORTY_TWO);
  yield* feedFromTile(h, FORTY_TWO, owed(h, FORTY_TWO), {
    at: BY_THE_CANNON,
    deadline: () => (offTheTile() || freshComingIn(h) !== undefined ? 0 : Infinity),
  });
  yield* stepOntoFortyTwo(h);
  const callLateSpawn = sixtySpawnCaller(h);
  let spammed: number | undefined = FORTY_TWO;
  while (h.game.healersOut < h.game.healersTotal || atTheCannon(h).length > 0) {
    callLateSpawn();
    spammed = stillSpammed(h, spammed);
    const next = spammed ?? lastToDieAtTheCannon(h)?.id;
    yield* next === undefined || !mayFeed(h, next) ? h.wait() : feedOnce(h, next);
  }
}

// returns a check that calls "60sp" once the 54s is late
function sixtySpawnCaller(h: HealerApi): () => void {
  let called = false;
  return () => {
    if (!called && h.time >= FIFTY_FOUR_PICKED - TICK / 2 && h.game.healersOut < h.game.healersTotal) {
      h.chat(SIXTY_SPAWN_CALL);
      called = true;
    }
  };
}

// the reserve to spam: a fresh one coming in, else the one spammed while it's owed code foods and outlives the rest
function stillSpammed(h: HealerApi, spammed: number | undefined): number | undefined {
  const fresh = freshComingIn(h);
  if (fresh !== undefined) {
    return fresh.id;
  }
  return spammed !== undefined && owed(h, spammed) > 0 && !outlived(h, spammed) ? spammed : undefined;
}

// a food on the healer, stopped when another fresh reserve comes in
function* feedOnce(h: HealerApi, id: number): ScriptSteps {
  const tick = h.game.tick;
  yield* feedUpTo(h, id, 1, { deadline: () => (switchDue(h, id) ? 0 : Infinity) });
  if (h.game.tick === tick) {
    yield* h.wait();
  }
}

function owed(h: HealerApi, id: number): number {
  return hasDied(h, id) ? 0 : Math.max((CODE_FOODS[id] ?? 0) - foodsEaten(h, id), 0);
}

// a fresh reserve following a player and still walking, within reach
function freshComingIn(h: HealerApi): HealerView | undefined {
  return h.game.healers.find(
    (healer) =>
      healer.id > FORTY_TWO &&
      !healer.dying &&
      healer.foodsEaten === 0 &&
      healer.target?.kind === "player" &&
      !sameTile(healer.nextPosition, healer.position) &&
      chebyshev(healer.position, h.me.position) <= MOVE_IN_REACH,
  );
}

// whether another fresh reserve came in, which takes the spam over
function switchDue(h: HealerApi, feeding: number): boolean {
  const fresh = freshComingIn(h);
  return fresh !== undefined && fresh.id !== feeding;
}

// until the 54s picks its target, the player only feeds healers beside it, so it stays out of the spawn's sight
function mayFeed(h: HealerApi, id: number): boolean {
  const healer = livingHealer(h, id);
  return (
    healer !== undefined && (h.time >= FIFTY_FOUR_PICKED - TICK / 2 || chebyshev(healer.position, h.me.position) <= 1)
  );
}

// the living healers by the cannon, leaving out unfed ones still walking in, which get fed once in reach
function atTheCannon(h: HealerApi): HealerView[] {
  return h.game.healers.filter(
    (healer) =>
      !healer.dying &&
      chebyshev(healer.position, WEST_LAUNCHER) <= AT_THE_CANNON &&
      !(healer.foodsEaten === 0 && !sameTile(healer.nextPosition, healer.position)),
  );
}

// the healer at the cannon that poison kills last, which outlives the others' eggs and food (user)
function lastToDieAtTheCannon(h: HealerApi): HealerView | undefined {
  const deaths = new Map(atTheCannon(h).map((healer) => [healer, deathTick(poisonEstimate(healer), h.game.tick)]));
  return [...deaths.keys()].sort((a, b) => deaths.get(b)! - deaths.get(a)!)[0];
}

function settledAway(h: HealerApi, id: number): boolean {
  const healer = livingHealer(h, id);
  return (
    healer !== undefined &&
    sameTile(healer.nextPosition, healer.position) &&
    chebyshev(healer.position, h.me.position) > 1
  );
}

// whether the healer follows no player, e.g. after spraying one, so it won't come to the cannon
function notComing(h: HealerApi, id: number): boolean {
  const healer = livingHealer(h, id);
  return healer !== undefined && healer.target?.kind !== "player" && h.game.tick - healer.spawnedOn > PICK_TICKS;
}

// With the 42s's foods in, the player steps onto it once the 54s has picked, so the 48s settles south of it (user)
function* stepOntoFortyTwo(h: HealerApi): ScriptSteps {
  if (owed(h, FORTY_TWO) > 0 || freshComingIn(h) !== undefined) {
    return;
  }
  yield* h.waitUntil(() => h.time >= FIFTY_FOUR_PICKED - TICK / 2 || freshComingIn(h) !== undefined);
  const fortyTwo = livingHealer(h, FORTY_TWO);
  if (freshComingIn(h) === undefined && fortyTwo !== undefined && chebyshev(fortyTwo.position, h.me.position) === 1) {
    yield* h.walkTo(fortyTwo.position);
  }
}

// whether a healer at the cannon dies later than the 54s, by poison, so it takes the next food (user)
function outlived(h: HealerApi, spammed: number): boolean {
  const last = lastToDieAtTheCannon(h);
  return spammed === FIFTY_FOUR && last !== undefined && last.id !== spammed && owed(h, spammed) <= SPARED_FOODS;
}
