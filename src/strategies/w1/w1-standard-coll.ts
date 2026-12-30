import { collectorScript, tile, type TutorialSlide } from "ba-sim";
import { LOS_TIP } from "ba-sim/presets";
import { HEALER_SPAWN, RUN_UP_WEST_START, WEST_OF_RUNNER_SPAWN } from "ba-sim/tiles";

/**
 * Run up west side, blocks the 12s runner from the west.
 * When idle, the def should block runners instead.
 */
export default collectorScript({
  id: "w1-standard-coll",
  name: "Standard coll",
  role: "collector",
  waves: [1],
  formats: ["DuoAtt"],
  tutorials: () => [WELCOME, RUN_UP, BLOCK],
  params: { idle: { kind: "toggle", label: "Idle", default: false } },
  *run(c, { idle }) {
    c.keepCalling();
    if (idle) {
      return;
    }
    yield* c.startWalking(RUN_UP_WEST_START);
    yield* c.waitUntilTime(1.2);
    c.showTutorial(WELCOME);
    yield* c.waitUntilTime(3.0);
    yield* c.startWalking(tile(25, 46));
    yield* c.waitUntilTime(4.8);
    c.showTutorial(RUN_UP);
    yield* c.waitUntilTime(7.8);
    yield* c.startWalking(WEST_OF_RUNNER_SPAWN);
    yield* c.waitUntilTime(9.0);
    c.showTutorial(BLOCK);
  },
});

//#region tutorials

const WELCOME: TutorialSlide = {
  title: "Welcome to collector",
  body:
    "Coll is a support role. Aside from picking up and loading eggs, your job involves blocking runners on waves 1-4, and " +
    "luring certain healers in later waves, depending on the strat.\n\nYou're kind of the glue of the team. Being observant and " +
    "communicating with your teammates goes a long way.",
};
const RUN_UP: TutorialSlide = {
  title: "Run up west",
  body: "Like the attackers, you should run up along the west side so the 6s healer doesn't lure onto you.",
  tip: LOS_TIP,
  los: HEALER_SPAWN,
  points: [{ at: { kind: "tile", tile: RUN_UP_WEST_START } }],
};
const BLOCK: TutorialSlide = {
  title: "Block the 12s runner",
  body:
    "Don't block the first runner on wave 1. Before the second runner spawns, stand 1w of the spawn cave so that it can't move west.\n\n " +
    "You can remain there for the rest of the wave. Be prepared to call around 30s in case the attackers are still waking up.",
  points: [{ at: { kind: "tile", tile: WEST_OF_RUNNER_SPAWN }, label: "Block" }],
};

//#endregion
