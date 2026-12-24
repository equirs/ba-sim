import type { CombatNpcView, AttackerApi, ScriptSteps } from "../../core/api";
import { tile } from "../../core/tile";
import { TICK } from "../../core/time";
import { FIGHTER_SPAWN, RANGER_SPAWN, RUN_UP_WEST_START } from "../../tiles";
import { takeArrows } from "../../utils/attacker/attacking";
import { bowFor } from "../../utils/attacker/venator";
import { clawsBefore } from "../../utils/attacker/fighting";
import { fightCombatNpcs } from "../../utils/attacker/fight-loop";
import { SpecLures } from "../../utils/attacker/spec-lures";
import { runUpWest } from "../../utils/movement/run-up";
import { combatCleared, spawnedFrom } from "../../utils/penance/combat-npcs";

// The attackers' fights on W5 54s and Yolo: bows from far west in the first call, then a claw spec for each of the last
// two spawns of their kind.

const CALL_CHANGE = 30.6;
// the last two spawns, which the attackers claw spec
const SPECCED_FROM = 30.0;
const LAST_SPAWN = 36.0;

// far west and close to the ranger spawn, for venator bounces on the rangers
const MAIN_HOME = tile(16, 44);
const SECOND_HOME = tile(16, 45);
// 1 south of the fighter spawn, out of the healer spawn's sight, to claw spec the 36s fighter as it spawns
const BY_THE_FIGHTERS = tile(FIGHTER_SPAWN.x, FIGHTER_SPAWN.y - 1);
// back by the fighter spawn before the 36s healer spawns (never in its sight at 36.0), to spec at 36.0
const BACK_FOR_THE_LAST_SPAWN = 35.4;
// where the 2a claw specs the 36s ranger from
const BY_THE_RANGERS = tile(RANGER_SPAWN.x - 1, RANGER_SPAWN.y);

/**
 * Plays the main attacker's fights: takes arrows, runs up to west of the ranger spawn out of the healers' sight, and bows
 * fighters first and rangers otherwise. Claw specs the 30s fighter, and the 36s fighter from beside its spawn. Returns
 * once no fighters or rangers are left.
 */
export function* mainWestSpecs(m: AttackerApi): ScriptSteps {
  yield* takeArrows(m, RUN_UP_WEST_START);
  yield* runUpWest(m, MAIN_HOME);
  const specced = (npc: CombatNpcView) => npc.kind === "fighter" && spawnedFrom(npc, SPECCED_FROM);
  const plan = {
    prefer: "fighter",
    loadout: (npc: CombatNpcView) => (specced(npc) ? "claws" : bowFor(m, npc)),
    spec: specced,
    ready: clawsBefore(m, [SPECCED_FROM, LAST_SPAWN]),
    lures: new SpecLures([SPECCED_FROM, LAST_SPAWN]),
    home: MAIN_HOME,
    // back to the spot between bow attacks, so the attackers never pull healers west
    kiteTo: MAIN_HOME,
  } as const;
  // only what's in bow range during the first call, so the main stays west
  yield* fightCombatNpcs(m, { ...plan, chase: false, done: () => m.time >= CALL_CHANGE });
  const walkBack = () => TICK * m.previewLandings(m.clicks.walk(BY_THE_FIGHTERS)).length;
  yield* fightCombatNpcs(m, { ...plan, done: () => m.time + walkBack() >= BACK_FOR_THE_LAST_SPAWN - TICK / 2 });
  yield* m.startWalking(BY_THE_FIGHTERS);
  yield* m.waitUntil(() => m.time >= LAST_SPAWN);
  yield* fightCombatNpcs(m, {
    ...plan,
    home: BY_THE_FIGHTERS,
    kiteTo: BY_THE_FIGHTERS,
    done: () => combatCleared(m),
  });
}

const noneAlive = (a: AttackerApi) => a.game.combatNpcs.every(({ dying }) => dying);
// fighters or rangers left from before the last spawn
const leftovers = (a: AttackerApi) => a.game.combatNpcs.some((npc) => !npc.dying && !spawnedFrom(npc, LAST_SPAWN));

/**
 * Plays the 2nd attacker's fights: like {@link mainWestSpecs}, with rangers first and claw specs on the 30s and 36s
 * rangers. With nothing left before the 36s, specs that ranger from 1 west of its spawn and returns at once.
 */
export function* secondWestSpecs(a: AttackerApi): ScriptSteps {
  yield* takeArrows(a, RUN_UP_WEST_START);
  yield* runUpWest(a, SECOND_HOME);
  const specced = (npc: CombatNpcView) => npc.kind === "ranger" && spawnedFrom(npc, SPECCED_FROM);
  const plan = {
    prefer: "ranger",
    loadout: (npc: CombatNpcView) => (specced(npc) ? "claws" : bowFor(a, npc)),
    spec: specced,
    ready: clawsBefore(a, [SPECCED_FROM, LAST_SPAWN]),
    home: SECOND_HOME,
    kiteTo: SECOND_HOME,
  } as const;
  yield* fightCombatNpcs(a, { ...plan, chase: false, done: () => a.time >= CALL_CHANGE });
  yield* fightCombatNpcs(a, { ...plan, done: () => combatCleared(a) || noneAlive(a) });
  let specUsed = () => false;
  if (noneAlive(a) && a.time < LAST_SPAWN) {
    yield* a.walkTo(BY_THE_RANGERS);
    yield* a.waitUntilTime(LAST_SPAWN);
    const energy = a.me.specEnergy;
    specUsed = () => a.me.specEnergy < energy;
  }
  yield* fightCombatNpcs(a, { ...plan, done: () => combatCleared(a) || (specUsed() && !leftovers(a)) });
}
