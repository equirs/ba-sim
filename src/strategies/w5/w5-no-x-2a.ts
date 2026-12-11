import { teammateScript, tile, type CombatNpcView, type PlayerApi } from "ba-sim";
import {
  bowFor,
  clawsBefore,
  combatCleared,
  fightCombatNpcs,
  heardChat,
  nearsEastCannonWall,
  redStep,
  runUpWest,
  spawnedFrom,
  takeArrows,
  holdsForRezonedRp,
  redTargets,
  type RedPlan,
  type RedTargets,
} from "ba-sim/strats";
import { EAST_LAUNCHER, RANGER_SPAWN, RUN_UP_WEST_START } from "ba-sim/tiles";

// far west and close to the ranger spawn, for venator bounces on the rangers (user)
const WEST_OF_RANGER_SPAWN = tile(16, 45);
const CALL_CHANGE = 30.6;
// the last ranger spawns, which the 2a claw specs
const SPECCED_FROM = 30.0;
const LAST_SPAWN = 36.0;
// beside the east launcher, where the 2a shoots from
const BY_THE_LAUNCHER = tile(39, 34);
const THIRTY_SIX_SECOND = 5;
// where the 2a claw specs the 36s ranger from (user)
const WEST_OF_RANGER_SPAWN_BY_1 = tile(RANGER_SPAWN.x - 1, RANGER_SPAWN.y);

const specced = (npc: CombatNpcView) => npc.kind === "ranger" && spawnedFrom(npc, SPECCED_FROM);

// 2 reds saved for the 36s as it reaches the cannon, or 1 after a 51p, left loaded for the shots during the main's
// cape. Spares go at the 18s or 24s whenever the launcher would hit one, which can't hurt even without a 51p (user).
function heardFiftyOne(p: PlayerApi): boolean {
  return heardChat(p, "51p");
}

// a shooter on the stand also holds for a teammate rezoning an rp
function redPlan(a: PlayerApi, seen?: RedTargets): RedPlan {
  const plan = {
    savedFor: THIRTY_SIX_SECOND,
    saved: heardFiftyOne(a) ? 1 : 2,
    spareAt: [3, 4],
    cue: () => nearsEastCannonWall(a, THIRTY_SIX_SECOND),
  };
  return seen === undefined ? plan : { ...plan, hold: () => holdsForRezonedRp(a, plan, seen) };
}

const noneAlive = (a: PlayerApi) => a.game.combatNpcs.every(({ dying }) => dying);
// fighters or rangers left from before the last spawn
const leftovers = (a: PlayerApi) => a.game.combatNpcs.some((npc) => !npc.dying && !spawnedFrom(npc, LAST_SPAWN));

/**
 * Takes arrows and runs up to west of the ranger spawn, out of the healers' sight. Bows rangers first and fighters
 * otherwise, from there during the first call, and claw specs the 30s and 36s rangers with the melee switch. With no
 * fighters or rangers left before the 36s, it specs the 36s ranger from 1 west of its spawn and leaves at once. Then runs
 * to the east cannon, shoots spare reds at the 18s and 24s, and saves 2 for the 36s as it reaches the platform.
 */
export default teammateScript({
  id: "w5-no-x-2a",
  name: "W5 No X 2a",
  role: "attacker",
  waves: [5],
  *run(a) {
    a.keepCalling();
    yield* takeArrows(a, RUN_UP_WEST_START);
    yield* runUpWest(a, WEST_OF_RANGER_SPAWN);
    const plan = {
      prefer: "ranger",
      loadout: (npc: CombatNpcView) => (specced(npc) ? "claws" : bowFor(a, npc)),
      spec: specced,
      ready: clawsBefore(a, [SPECCED_FROM, LAST_SPAWN]),
      home: WEST_OF_RANGER_SPAWN,
      // back to the spot between bow attacks, so the attackers never pull healers west (user)
      kiteTo: WEST_OF_RANGER_SPAWN,
    } as const;
    // only what's in bow range during the first call, so the 2a stays west
    yield* fightCombatNpcs(a, { ...plan, chase: false, done: () => a.time >= CALL_CHANGE });
    yield* fightCombatNpcs(a, { ...plan, done: () => combatCleared(a) || noneAlive(a) });
    // With no leftovers, the 2a claw specs the 36s ranger as it spawns and goes straight to the cannon (user)
    let specUsed = () => false;
    if (noneAlive(a) && a.time < LAST_SPAWN) {
      yield* a.walkTo(WEST_OF_RANGER_SPAWN_BY_1);
      yield* a.waitUntilTime(LAST_SPAWN);
      const energy = a.me.specEnergy;
      specUsed = () => a.me.specEnergy < energy;
    }
    yield* fightCombatNpcs(a, { ...plan, done: () => combatCleared(a) || (specUsed() && !leftovers(a)) });
    yield* a.startWalking(BY_THE_LAUNCHER);
    const seen = redTargets();
    while (a.game.eggsLoaded("red") > 0 && a.game.healers.some(({ dying }) => !dying)) {
      yield* redStep(a, EAST_LAUNCHER, redPlan(a, seen));
    }
  },
});
