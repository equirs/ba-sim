import { teammateScript, tile, type CombatNpcView, type PlayerApi } from "ba-sim";
import {
  bowFor,
  clawsBefore,
  fightCombatNpcs,
  livingCombatNpc,
  nearsEastCannonWall,
  redStep,
  spawnedFrom,
  takeArrows,
  withinClickRange,
  type RedPlan,
} from "ba-sim/strats";
import { EAST_LAUNCHER, RUN_UP_WEST_START } from "ba-sim/tiles";

// the recorded run-up's turn north, to west of the ranger spawn, as far west as the attackers reasonably get during the
// first call (user)
const RUN_UP_TURN = 5.4;
// far west and close to the ranger spawn, for venator bounces on the rangers (user)
const WEST_OF_RANGER_SPAWN = tile(16, 45);
const CALL_CHANGE = 30.6;
// the last ranger spawns, which the 2a claw specs
const SPECCED_FROM = 30.0;
const LAST_SPAWN = 36.0;
// beside the east launcher, where the 2a shoots from
const BY_THE_LAUNCHER = tile(39, 34);
const THIRTY_SIX_SECOND = 5;

const specced = (npc: CombatNpcView) => npc.kind === "ranger" && spawnedFrom(npc, SPECCED_FROM);

// 2 reds saved for the 36s as it reaches the cannon, or 1 after a 51p, left loaded for the shots during the main's
// cape. Spares go at the 18s or 24s whenever the launcher would hit one, which can't hurt even without a 51p (user).
function heardFiftyOne(p: PlayerApi): boolean {
  return p.chatMessages.some(({ text }) => /^51p$/i.test(text));
}

function redPlan(a: PlayerApi): RedPlan {
  return {
    savedFor: THIRTY_SIX_SECOND,
    saved: heardFiftyOne(a) ? 1 : 2,
    spareAt: [3, 4],
    cue: () => nearsEastCannonWall(a, THIRTY_SIX_SECOND),
  };
}

function combatDone(a: PlayerApi): boolean {
  return a.time >= LAST_SPAWN && a.game.combatNpcs.every(({ dying }) => dying);
}

/**
 * Takes arrows and runs up to west of the ranger spawn, out of the healers' sight. Bows rangers first and fighters
 * otherwise, from there during the first call, and claw specs the 30s and 36s rangers with the melee switch. Then runs
 * to the east cannon, shoots spare reds at the 18s and 24s, and saves 2 for the 36s as it reaches the platform.
 */
export default teammateScript({
  id: "w5-1x-54s-2a",
  name: "1x 54s 2a",
  role: "attacker",
  waves: [5],
  *run(a) {
    a.keepCalling();
    yield* takeArrows(a);
    yield* a.startWalking(RUN_UP_WEST_START);
    yield* a.waitUntilTime(RUN_UP_TURN);
    yield* a.startWalking(WEST_OF_RANGER_SPAWN);
    yield* a.waitUntil(() => withinClickRange(a, livingCombatNpc(a, "ranger", 1)));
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
    yield* fightCombatNpcs(a, { ...plan, done: () => combatDone(a) });
    yield* a.startWalking(BY_THE_LAUNCHER);
    while (a.game.eggsLoaded("red") > 0 && a.game.healers.some(({ dying }) => !dying)) {
      yield* redStep(a, EAST_LAUNCHER, redPlan(a));
    }
  },
});
