import { attackerScript, tile, type CombatNpcView, type AttackerApi } from "ba-sim";
import { clawsBefore, fightCombatNpcs, SafetySpec, takeArrows, type FightPlan } from "ba-sim/utils/attacker";
import { runUpWest } from "ba-sim/utils/movement";
import { seenMoves, spawnedAt } from "ba-sim/utils/penance";
import { BY_THE_RANGER_SPAWN, RUN_UP_WEST_START } from "ba-sim/tiles";

// next to the main by the fighter spawn, for the 30s fighter spec
const BY_THE_FIGHTER_SPAWN = tile(23, 46);
// specced spawns by spawn order, and their usual spawn times
const TWENTY_FOUR_SECOND_RANGER = 4;
const THIRTY_SECOND_FIGHTER = 5;
const SPECCED_SPAWNS = [24.0, 30.6];
// first fighter and ranger must die first so 18s spawns come on time
const FIRST_SPAWN = 6.0;

const isSpecced = ({ kind, id }: CombatNpcView) =>
  (kind === "ranger" && id === TWENTY_FOUR_SECOND_RANGER) || (kind === "fighter" && id === THIRTY_SECOND_FIGHTER);
// might not have enough spec energy for 24s ranger if a 6s spawn needed it
const skippedAfter = (safety: SafetySpec, { kind, id }: CombatNpcView) =>
  safety.used && kind === "ranger" && id === TWENTY_FOUR_SECOND_RANGER;

/**
 * Grab arrows, camp the ranger spawn, help with fighters. Claw spec 24s ranger and 30s fighter.
 * A 6s spawn might need a spec if the first hit is very low, then skip the 24s ranger's.
 */
export default attackerScript({
  id: "w2-eggless-2a",
  name: "Eggless 2a",
  role: "attacker",
  waves: [2],
  formats: ["DuoAtt"],
  *run(m) {
    m.keepCalling();
    yield* takeArrows(m, RUN_UP_WEST_START);
    yield* runUpWest(m, BY_THE_RANGER_SPAWN);
    // main shrinks early to force a runner if first runner is s, otherwise shrinks at 30.0
    const mainShrinksAtThirty = () => seenMoves(m, 1)[0] !== "south";
    const safety = new SafetySpec(m, (npc) => spawnedAt(npc, FIRST_SPAWN));
    const plan: FightPlan = {
      prefer: "ranger",
      first: (npc) => spawnedAt(npc, FIRST_SPAWN),
      loadout: (npc) => (safety.wants(npc) || isSpecced(npc) ? "claws" : "bow"),
      spec: (npc) => safety.wants(npc) || (isSpecced(npc) && !skippedAfter(safety, npc)),
      specFirst: true,
      ready: () => clawsBefore(m, safety.used ? SPECCED_SPAWNS.slice(1) : SPECCED_SPAWNS)(),
      swingThroughCallChange: (npc) => mainShrinksAtThirty() && npc.kind === "fighter" && isSpecced(npc),
    };
    yield* fightCombatNpcs(m, {
      ...plan,
      home: BY_THE_RANGER_SPAWN,
      kiteTo: BY_THE_RANGER_SPAWN,
      done: diedOnce(m, "ranger", TWENTY_FOUR_SECOND_RANGER),
    });
    yield* fightCombatNpcs(m, { ...plan, home: BY_THE_FIGHTER_SPAWN });
  },
});

// whether the npc has spawned and is dying or gone
function diedOnce(m: AttackerApi, kind: "fighter" | "ranger", id: number): () => boolean {
  let spawned = false;
  return () => {
    const npc = m.game.combatNpcs.find((other) => other.kind === kind && other.id === id);
    spawned ||= npc !== undefined;
    return spawned && (npc === undefined || npc.dying);
  };
}
