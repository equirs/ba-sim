import { FIGHTER_CAVE, NORTH_WEST_OF_TRAP, teammateScript, tile } from "ba-sim";

const LAST_RUNNER = 9;

/** A 2a who stands on the north-west trap food from when the last runner goes west, and steps off at 72.0 to multikill. */
export default teammateScript({
  id: "w9-2a-last-west",
  name: "Multikill a last west runner",
  role: "attacker",
  waves: [9],
  params: {},
  create() {
    return function* (a) {
      yield* a.walkTo(FIGHTER_CAVE);
      if ((yield* a.firstMovementOf(LAST_RUNNER)) !== "west") {
        return;
      }
      yield* a.walkTo(NORTH_WEST_OF_TRAP);
      a.note("2a holding the trap food");
      yield* a.waitUntilTime(72.0);
      yield* a.startWalking(tile(NORTH_WEST_OF_TRAP.x - 1, NORTH_WEST_OF_TRAP.y + 1));
    };
  },
});
