import { teammateScript, tile, type CombatNpcView, type PlayerApi, type ScriptSteps } from "ba-sim";
import {
  bowFor,
  clawsBefore,
  fightCombatNpcs,
  guaranteedInterface,
  holdWaveEndCheck,
  livingCombatNpc,
  outlastsStall,
  spawnedFrom,
  SpecLures,
  takeArrows,
  withinClickRange,
} from "ba-sim/strats";
import { EAST_LAUNCHER, RUN_UP_WEST_START } from "ba-sim/tiles";

const MAX_CAPE_TICKS = 8;
const CAPE_REDS = { launcher: EAST_LAUNCHER, shooters: 3 };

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
// with the guaranteed interface the main capes a tick sooner, since its second holds the check a tick past the stall
const FORCED_FIFTY_ONE_CAPE = 45.0;
const TICK = 0.6;
// where the main heads after the last claw spec, which brings a 36s that relures onto them into the reds' range (user)
const TOWARD_THE_CANNON = tile(38, 31);
// the cape goes on then, a tick ahead of the first emote (user), and a walk still going stops, since a cape started
// while moving stalls a tick longer
const STOP_FOR_THE_CAPE = 44.4;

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
  id: "w5-no-x-main",
  name: "W5 no X main",
  role: "attacker",
  waves: [5],
  *run(m) {
    m.keepCalling();
    yield* takeArrows(m, RUN_UP_WEST_START);
    yield* m.waitUntilTime(RUN_UP_TURN);
    yield* m.startWalking(WEST_OF_RANGER_SPAWN);
    yield* m.waitUntil(() => withinClickRange(m, livingCombatNpc(m, "fighter", 1)));
    const plan = {
      prefer: "fighter",
      loadout: (npc: CombatNpcView) => (specced(npc) ? "claws" : bowFor(m, npc)),
      spec: specced,
      ready: clawsBefore(m, [SPECCED_FROM, LAST_SPAWN]),
      lures: new SpecLures([SPECCED_FROM, LAST_SPAWN]),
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
      yield* fiftyOneCape(m);
      yield* holdWaveEndCheck(m);
    }
  },
});

// The guaranteed interface goes with the cape when the healers look set to outlive the 51.0 check, counting the reds
// the collector, defender and 2nd attacker dupe during it. The defender's fake multi takes the runners. A forced cape
// goes at 45.0, so the check its second holds a tick past the stall is still 51.0, else the cape waits for 45.6.
function* fiftyOneCape(m: PlayerApi): ScriptSteps {
  const outlasts = () => outlastsStall(m, MAX_CAPE_TICKS, { reds: CAPE_REDS, runnersDieWithin: () => true });
  if (!outlasts()) {
    yield* m.waitUntilTime(FIFTY_ONE_CAPE);
  }
  yield* m.stall("max-cape", ...(outlasts() ? guaranteedInterface(m) : []));
}

// waits until 45.0. When a cape will follow, it wears the cape at 44.4 and stops a walk still going then
function* standByForTheCape(m: PlayerApi): ScriptSteps {
  while (m.time < FORCED_FIFTY_ONE_CAPE - TICK / 2) {
    const setUp = heardFiftyOne(m) && m.time >= STOP_FOR_THE_CAPE - TICK / 2;
    const stop = setUp && m.ticksToArrive() > 0 ? [m.clicks.walk(m.me.position)] : [];
    const clicks = setUp ? [...stop, ...m.clicks.wield("infernal-max-cape")] : [];
    yield* clicks.length > 0 ? m.send(...clicks) : m.wait();
  }
}
