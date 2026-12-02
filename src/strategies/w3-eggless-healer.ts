import { healerScript, tile, type HealerApi, type Tile } from "ba-sim";
import { deathAfter, feedAroundRunners, guessPoison, walkOffRunnerPaths } from "ba-sim/strats";

// the W2 eggless healer's spots: by the trap, then the 6s healer's path
const BY_TRAP = tile(46, 36);
const SIXES_PATH = tile(43, 43);
// after the 6s healer's poison, where the healer blocks it if it lures onto the collector or a runner farther west
// (user)
const BY_CAVE = tile(40, 46);
const CALL_CHANGE = 30.0;
const TICK = 0.6;
// the latest end the user expects
const WAVE_END = Math.round(46.2 / TICK);

// foods per healer by spawn order, before and after the call change
const FIRST_CALL = [1, 6, 1];
const SECOND_CALL = [0, 0, 3];
// enough foods to keep feeding a healer until it dies
const UNTIL_DEAD = 99;

/**
 * Feeds 1-6-1 (1-6-2 on tofu or worms), then 0-0-3 (0-0-2) after the call change. Waits by the healer cave after the 6s
 * healer's poison. Never bumps a runner: feeds and walks hold while the next steps would block one.
 */
export default healerScript({
  id: "w3-eggless-healer",
  name: "W3 eggless healer",
  role: "healer",
  waves: [3],
  codes: [{ text: "W3 (24)\n1 6 1\n0 0 3", end: 43.8 }],
  *run(h) {
    h.keepCalling();
    yield* h.stockPoison();
    // walks off as soon as it stocks and calls on the way, as in other waves; no runner is out before 6.0
    yield* h.send(h.clicks.walk(BY_TRAP));
    const firstCall = yield* h.hearCall();
    // the dispenser stocks 9 tofu, 9 worms and 8 meat, so tofu and worms leave a spare for the 3rd healer
    const spare = Math.max(0, h.me.count(firstCall) - FIRST_CALL.reduce((sum, foods) => sum + foods, 0));
    const feed = (healerId: number, foods: number) => feedAroundRunners(h, healerId, foods, { deadline: CALL_CHANGE });
    const walkUntil = (to: Tile, seconds: number) =>
      walkOffRunnerPaths(h, to, Math.max(0, Math.round((seconds - h.time) / TICK)));
    yield* h.waitUntilTime(2.4);
    yield* walkUntil(BY_TRAP, 6.6);
    yield* h.waitUntilTime(6.6);
    yield* walkUntil(SIXES_PATH, 9.0);
    yield* feed(1, FIRST_CALL[0]!);
    yield* walkOffRunnerPaths(h, BY_CAVE);
    yield* h.waitUntilTime(12.0);
    yield* feed(2, FIRST_CALL[1]!);
    yield* walkOffRunnerPaths(h, BY_CAVE);
    const thirdFed = yield* feed(3, FIRST_CALL[2]! + spare);
    const secondCall = [...SECOND_CALL];
    secondCall[2] = Math.max(0, secondCall[2]! - Math.max(0, thirdFed - FIRST_CALL[2]!));
    // the heard call blanks when the call changes. The food is a guess until the defender calls
    yield* h.waitUntil(() => h.heard !== firstCall, Infinity);
    const food = guessPoison(h, firstCall);
    for (const [i, foods] of secondCall.entries()) {
      // a healer that spawned at the call change missed its first call food, so it's fed until it dies
      const late = (h.game.healers.find(({ id }) => id === i + 1)?.spawnedOn ?? 0) >= Math.round(CALL_CHANGE / TICK);
      if (foods > 0 || late) {
        yield* feedAroundRunners(h, i + 1, late ? UNTIL_DEAD : foods, { food });
      }
    }
    for (const { id } of h.game.healers) {
      while (outlivesWaveEnd(h, id)) {
        yield* feedAroundRunners(h, id, 1, { food });
      }
    }
    yield* walkOffRunnerPaths(h, BY_CAVE);
  },
});

// a healer whose foods came late outlives the latest planned end
function outlivesWaveEnd(h: HealerApi, healerId: number): boolean {
  const healer = h.game.healers.find(({ id, dying }) => id === healerId && !dying);
  const heard = h.heard;
  return (
    healer !== undefined && heard !== null && h.me.count(heard) > 0 && deathAfter(healer, 0, h.game.tick) > WAVE_END
  );
}
