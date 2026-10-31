import { EAST_TRAP } from "../sim/arena-layout";
import type { DefenderApi } from "../sim/scripting/defender-api";
import type { ScriptSteps } from "../sim/scripting/script";
import { defenderScript } from "../sim/scripting/script-info";
import { tile, type Tile } from "../sim/tile";
import { henkeSetUp, NORTH_WEST_OF_TRAP, RECOVERY_FOOD, recoverWestRunner } from "./henke";
import { EAST_OF_TRAP, WEST_OF_RUNNER_SPAWN } from "./tiles";

// where standing until 13.8 delays a first east runner's walk to the trap food by a tick
const EAST_RUNNER_BLOCK = tile(37, 45);
const SOUTH_FOOD = tile(40, 44);
const NORTH_FOOD = tile(40, 41);
// the latest click onto the trap food depends on how far this is from it
const WAITING_TILE = tile(EAST_TRAP.x - 1, 41);

/**
 * Solo wave 4 strat used in leeches, which kills every runner by 42.0 without repairing: Henke setup, a reaction 
 * to the first runner, food for the next two, a spawn block until 26.4, then blocking the trap food until a 
 * multikill at 36.0. Clicking from the waiting tile onto the trap food later than 31.2 lets a second east runner 
 * eat it first.
 */
export const soloWaveFour = defenderScript({
  id: "w4-solo-42s",
  name: "Solo 42s",
  role: "defender",
  waves: [4],
  params: { trapFoodClick: { kind: "seconds", label: "Trap food click", default: 31.2 } },
  create({ trapFoodClick }) {
    return function* (d) {
      yield* henkeSetUp(d, () => firstReaction(d));
      const first = yield* d.firstMovementOf(1);
      if (first === "west") {
        yield* recoverWestRunner(d);
      } else if (first === "east") {
        yield* d.walkTo(EAST_RUNNER_BLOCK);
        yield* d.waitUntilTime(13.8);
      }
      yield* dropForNextRunners(d, first === "south");
      yield* d.walkTo(WEST_OF_RUNNER_SPAWN);
      d.note("blocking the spawn");
      yield* d.waitUntilTime(26.4);
      yield* d.walkTo(WAITING_TILE);
      yield* d.waitUntilTime(trapFoodClick);
      // a walk, as with shift-click, since a left-click on the food would take it
      yield* d.walkTo(NORTH_WEST_OF_TRAP);
      yield* d.waitUntilTime(36.0);
      yield* d.startWalking(EAST_OF_TRAP);
    };
  },
});

// where to head after the mainstack, once the first runner's direction is known
function firstReaction(d: DefenderApi): Tile | null {
  const reactions = { west: RECOVERY_FOOD, east: EAST_RUNNER_BLOCK, south: SOUTH_FOOD } as const;
  const first = d.game.runner(1)?.freeMovements[0];
  return first === undefined ? null : reactions[first];
}

/**
 * Waits on the first drop tile and drops once the first runner has eaten trap food, since food dropped earlier would
 * draw it away. A first south runner gets food further south, and a second if the next runner went south or east.
 */
function* dropForNextRunners(d: DefenderApi, firstWentSouth: boolean): ScriptSteps {
  yield* d.walkTo(firstWentSouth ? SOUTH_FOOD : NORTH_FOOD);
  yield* d.waitUntil(() => d.game.runner(1)?.dying !== false);
  d.note("first runner ate trap food");
  yield* d.dropCall(1);
  if (firstWentSouth && (yield* d.firstMovementOf(2)) !== "west") {
    yield* d.walkTo(NORTH_FOOD);
    yield* d.dropCall(1);
  }
}
