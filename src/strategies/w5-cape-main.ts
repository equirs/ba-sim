import { FIGHTER_CAVE, teammateScript } from "ba-sim";

// the stall starts on the call change tick, so the first call holds until 39.0
const CAPE_CLICK = 30.0;

/** The main, who scrolls and stalls wave 5 with the Herblore cape emote. */
export default teammateScript({
  id: "w5-cape-main",
  name: "Herblore cape stall",
  role: "attacker",
  waves: [5],
  params: {},
  create() {
    return function* (m) {
      yield* m.walkTo(FIGHTER_CAVE);
      yield* m.waitUntilTime(CAPE_CLICK);
      yield* m.stall("herblore-cape");
    };
  },
});
