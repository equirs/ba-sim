import { attackerScript, tile, type AttackerApi } from "ba-sim";
import { heardChat } from "ba-sim/utils/calls";
import { redStep, type RedPlan } from "ba-sim/utils/cannon";
import { nearsEastCannonWall, secondWestSpecs, holdsForRezonedRp, redTargets, type RedTargets } from "ba-sim/presets";
import { EAST_LAUNCHER } from "ba-sim/tiles";

// 1 south of the east launcher, the only tile to shoot it from
const BY_THE_LAUNCHER = tile(40, 33);
const THIRTY_SIX_SECOND = 5;
// 2 reds saved for the 36s as it reaches the cannon, or 1 after a 51p, left loaded for the shots during the main's
// cape. Spares go at the 18s or 24s whenever the launcher would hit one, which can't hurt even without a 51p.
function heardFiftyOne(p: AttackerApi): boolean {
  return heardChat(p, "51p");
}

// a shooter on the stand also holds for a teammate rezoning an rp
function redPlan(a: AttackerApi, seen?: RedTargets): RedPlan {
  const plan = {
    savedFor: THIRTY_SIX_SECOND,
    saved: heardFiftyOne(a) ? 1 : 2,
    spareAt: [3, 4],
    cue: () => nearsEastCannonWall(a, THIRTY_SIX_SECOND),
  };
  return seen === undefined ? plan : { ...plan, hold: () => holdsForRezonedRp(a, plan, seen) };
}

/**
 * Takes arrows and runs up to west of the ranger spawn, out of the healers' sight. Bows rangers first and fighters
 * otherwise, from there during the first call, and claw specs the 30s and 36s rangers with the melee switch. With no
 * fighters or rangers left before the 36s, it specs the 36s ranger from 1 west of its spawn and leaves at once. Then runs
 * to the east cannon, shoots spare reds at the 18s and 24s, and saves 2 for the 36s as it reaches the platform.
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
    yield* a.startWalking(BY_THE_LAUNCHER);
    const seen = redTargets();
    while (a.game.eggsLoaded("red") > 0 && a.game.healers.some(({ dying }) => !dying)) {
      yield* redStep(a, EAST_LAUNCHER, redPlan(a, seen));
    }
  },
});
