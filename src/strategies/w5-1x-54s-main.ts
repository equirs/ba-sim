import { teammateScript, tile, type CombatNpcView, type PlayerApi, type ScriptSteps } from "ba-sim";
import {
  bowFor,
  clawsBefore,
  fightCombatNpcs,
  holdWaveEndCheck,
  livingCombatNpc,
  spawnedFrom,
  takeArrows,
  withinClickRange,
} from "ba-sim/strats";
import { RUN_UP_WEST_START } from "ba-sim/tiles";

// the recorded run-up's turn north, to west of the ranger spawn, as far west as the attackers reasonably get during the
// first call (user)
const RUN_UP_TURN = 5.4;
// far west and close to the ranger spawn, for venator bounces on the rangers (user)
const WEST_OF_RANGER_SPAWN = tile(16, 44);
const CALL_CHANGE = 30.6;
// beside the fighter spawn, out of the healer spawn's sight
const BY_THE_FIGHTERS = tile(25, 46);
// back beside the fighter spawn before the 36s healer spawns (user: never in its sight at 36.0)
const BACK_FOR_THE_LAST_SPAWN = 35.4;
// the last fighter spawns, which the main claw specs
const SPECCED_FROM = 30.0;
const LAST_SPAWN = 36.0;
// a max cape clicked then moves the check to 51.0 (user); forcing items hold it for a 54.0 if the 51.0 misses
const FIFTY_ONE_CAPE = 45.6;
const TICK = 0.6;
// where the main heads after the last claw spec, which brings a 36s that relures onto them into the reds' range (user)
const TOWARD_THE_CANNON = tile(38, 31);
// a walk still going then stops, since a cape started while moving stalls a tick longer
const STOP_FOR_THE_CAPE = 45.0;

const specced = (npc: CombatNpcView) => npc.kind === "fighter" && spawnedFrom(npc, SPECCED_FROM);

function combatDone(m: PlayerApi): boolean {
  return m.time >= LAST_SPAWN && m.game.combatNpcs.every(({ dying }) => dying);
}

// the collector's or defender's call that the 36s healer is on them, so the reds can bring a 51.0
function heardFiftyOne(m: PlayerApi): boolean {
  return m.chatMessages.some(
    ({ role, channel, text }) =>
      (role === "collector" || role === "defender") && channel === "friends" && /^51p$/i.test(text),
  );
}

/**
 * Takes arrows and runs up to west of the ranger spawn, out of the healers' sight. Bows fighters first and rangers
 * otherwise, from there during the first call, and claw specs the 30s fighter and the 36s fighter, from beside its spawn,
 * with the melee switch. Then heads for (38,31) by the cannon, which brings a 36s that relures onto it into the reds'
 * range. On a "51p" call it max capes at 45.6 and holds the check with forcing items until the last death.
 */
export default teammateScript({
  id: "w5-1x-54s-main",
  name: "1x 54s main",
  role: "attacker",
  waves: [5],
  *run(m) {
    m.keepCalling();
    yield* takeArrows(m);
    yield* m.startWalking(RUN_UP_WEST_START);
    yield* m.waitUntilTime(RUN_UP_TURN);
    yield* m.startWalking(WEST_OF_RANGER_SPAWN);
    yield* m.waitUntil(() => withinClickRange(m, livingCombatNpc(m, "fighter", 1)));
    const plan = {
      prefer: "fighter",
      loadout: (npc: CombatNpcView) => (specced(npc) ? "claws" : bowFor(m, npc)),
      spec: specced,
      ready: clawsBefore(m, [SPECCED_FROM, LAST_SPAWN]),
      home: WEST_OF_RANGER_SPAWN,
      // back to the spot between bow attacks, so the attackers never pull healers west (user)
      kiteTo: WEST_OF_RANGER_SPAWN,
    } as const;
    // only what's in bow range during the first call, so the main stays west
    yield* fightCombatNpcs(m, { ...plan, chase: false, done: () => m.time >= CALL_CHANGE });
    yield* fightCombatNpcs(m, { ...plan, done: () => m.time >= BACK_FOR_THE_LAST_SPAWN });
    yield* m.startWalking(BY_THE_FIGHTERS);
    yield* m.waitUntil(() => m.time >= LAST_SPAWN);
    yield* fightCombatNpcs(m, { ...plan, home: BY_THE_FIGHTERS, kiteTo: BY_THE_FIGHTERS, done: () => combatDone(m) });
    yield* m.startWalking(TOWARD_THE_CANNON);
    yield* standByForTheCape(m);
    if (heardFiftyOne(m)) {
      yield* m.stall("max-cape");
      yield* holdWaveEndCheck(m);
    }
  },
});

// waits until 45.6, stopping a walk still going at 45.0 when a cape will follow
function* standByForTheCape(m: PlayerApi): ScriptSteps {
  while (m.time < FIFTY_ONE_CAPE - TICK / 2) {
    const stopForTheCape = heardFiftyOne(m) && m.time >= STOP_FOR_THE_CAPE - TICK / 2 && m.ticksToArrive() > 0;
    if (stopForTheCape) {
      yield* m.send(m.clicks.walk(m.me.position));
    } else {
      yield* m.wait();
    }
  }
}
