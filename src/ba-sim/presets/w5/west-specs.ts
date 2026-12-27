import type { CombatNpcView, AttackerApi, ScriptSteps } from "../../core/api";
import { tile } from "../../core/tile";
import { TICK } from "../../core/time";
import { FIGHTER_SPAWN, MAIN_FAR_WEST, RANGER_SPAWN, RUN_UP_WEST_START, SECOND_FAR_WEST } from "../../tiles";
import { takeArrows } from "../../utils/attacker/attacking";
import { bowFor } from "../../utils/attacker/venator";
import { clawsBefore } from "../../utils/attacker/fighting";
import { fightCombatNpcs } from "../../utils/attacker/fight-loop";
import { SpecLures } from "../../utils/attacker/spec-lures";
import { runUpWest } from "../../utils/movement/run-up";
import { combatCleared, spawnedFrom } from "../../utils/penance/combat-npcs";
import { FIRST_CALL_CHANGE } from "../../mechanics";

// Attackers on W5 54s and Yolo: bow from far west in first call, then claw spec the last two spawns.

// last two spawns, claw spec these
const SPECCED_FROM = 30.0;
const LAST_SPAWN = 36.0;

// 1s of the fighter spawn, out of healer spawn los. claw spec the 36s fighter from here
const BY_THE_FIGHTERS = tile(FIGHTER_SPAWN.x, FIGHTER_SPAWN.y - 1);
// be back by the fighter spawn before the 36s healer spawns, stay out of its los
const BACK_FOR_THE_LAST_SPAWN = 35.4;

/**
 * Main: grab arrows, camp west of the ranger spawn, fighters first. Claw spec 30s and 36s fighters, the last one from
 * beside its spawn. Returns once everything is dead.
 */
export function* mainWestSpecs(m: AttackerApi): ScriptSteps {
  yield* takeArrows(m, RUN_UP_WEST_START);
  yield* runUpWest(m, MAIN_FAR_WEST);
  const specced = (npc: CombatNpcView) => npc.kind === "fighter" && spawnedFrom(npc, SPECCED_FROM);
  const plan = {
    prefer: "fighter",
    loadout: (npc: CombatNpcView) => (specced(npc) ? "claws" : bowFor(m, npc)),
    spec: specced,
    ready: clawsBefore(m, [SPECCED_FROM, LAST_SPAWN]),
    lures: new SpecLures([SPECCED_FROM, LAST_SPAWN]),
    home: MAIN_FAR_WEST,
    // return to spot between shots so you don't pull healers west
    kiteTo: MAIN_FAR_WEST,
  } as const;
  // only shoot what's in range during the first call, stay west
  yield* fightCombatNpcs(m, { ...plan, chase: false, done: () => m.time >= FIRST_CALL_CHANGE });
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
// anything left from before the last spawn
const leftovers = (a: AttackerApi) => a.game.combatNpcs.some((npc) => !npc.dying && !spawnedFrom(npc, LAST_SPAWN));

// claw spec the 36s ranger from here
const BY_THE_RANGERS = tile(RANGER_SPAWN.x - 1, RANGER_SPAWN.y);

/**
 * 2a: like {@link mainWestSpecs}, but rangers first, claw spec 30s and 36s rangers. If there's nothing left before the
 * 36s, spec that ranger from 1w of its spawn and return right away.
 */
export function* secondWestSpecs(a: AttackerApi): ScriptSteps {
  yield* takeArrows(a, RUN_UP_WEST_START);
  yield* runUpWest(a, SECOND_FAR_WEST);
  const specced = (npc: CombatNpcView) => npc.kind === "ranger" && spawnedFrom(npc, SPECCED_FROM);
  const plan = {
    prefer: "ranger",
    loadout: (npc: CombatNpcView) => (specced(npc) ? "claws" : bowFor(a, npc)),
    spec: specced,
    ready: clawsBefore(a, [SPECCED_FROM, LAST_SPAWN]),
    home: SECOND_FAR_WEST,
    kiteTo: SECOND_FAR_WEST,
  } as const;
  yield* fightCombatNpcs(a, { ...plan, chase: false, done: () => a.time >= FIRST_CALL_CHANGE });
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
