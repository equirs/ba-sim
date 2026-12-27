import { attackerScript, type AttackerApi } from "ba-sim";
import { heardChat } from "ba-sim/utils/calls";
import { redStep, type RedPlan } from "ba-sim/utils/cannon";
import { nearsEastCannonWall, secondWestSpecs, holdsForRezonedRp, redTargets, type RedTargets } from "ba-sim/presets";
import { EAST_CANNON, EAST_LAUNCHER } from "ba-sim/tiles";

/**
 * Grab arrows, camp west of the ranger spawn during the first call. Rangers first, claw spec the 30s and 36s.
 * Then go to the east cannon, shoot spare reds at the 18s and 24s, save 2 for the 36s.
 */
export default attackerScript({
  id: "w5-54s-2a",
  name: "54s 2a",
  role: "attacker",
  waves: [5],
  formats: ["DuoAtt"],
  *run(a) {
    a.keepCalling();
    yield* secondWestSpecs(a);
    yield* a.startWalking(EAST_CANNON);
    const seen = redTargets();
    while (a.game.eggsLoaded("red") > 0 && a.game.healers.some(({ dying }) => !dying)) {
      yield* redStep(a, EAST_LAUNCHER, redPlan(a, seen));
    }
  },
});

const THIRTY_SIX_SECOND = 5;

// also hold reds if a teammate is rezoning an rp
function redPlan(a: AttackerApi, seen?: RedTargets): RedPlan {
  const plan = {
    savedFor: THIRTY_SIX_SECOND,
    saved: heardFiftyOne(a) ? 1 : 2,
    spareAt: [3, 4],
    cue: () => nearsEastCannonWall(a, THIRTY_SIX_SECOND),
  };
  return seen === undefined ? plan : { ...plan, hold: () => holdsForRezonedRp(a, plan, seen) };
}

// Save 2 reds for the 36s, or 1 after a 51p, to shoot during the main's cape. Shoot any spares at the 18s or 24s.
function heardFiftyOne(p: AttackerApi): boolean {
  return heardChat(p, "51p");
}
