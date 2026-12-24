import { attackerScript, tile, type CombatNpcView, type AttackerApi } from "ba-sim";
import { clawsBefore, fightCombatNpcs, SafetySpec, takeArrows, type FightPlan } from "ba-sim/utils/attacker";
import { runUpWest } from "ba-sim/utils/movement";
import { seenMoves, spawnedAt } from "ba-sim/utils/penance";
import { RUN_UP_WEST_START } from "ba-sim/tiles";

// beside the ranger spawn (18, 45), where a claw spec reaches it
const BY_THE_RANGER_SPAWN = tile(19, 45);
// beside the fighter spawn (24, 47), next to the main, where the 30s fighter gets the spec as it spawns
const BY_THE_FIGHTER_SPAWN = tile(23, 46);
// the specced spawns by spawn order, and their usual spawn times
const TWENTY_FOUR_SECOND_RANGER = 4;
const THIRTY_SECOND_FIGHTER = 5;
const SPECCED_SPAWNS = [24.0, 30.6];
// the first fighter and ranger, which die first so the 18s spawns come on time
const FIRST_SPAWN = 6.0;

const isSpecced = ({ kind, id }: CombatNpcView) =>
  (kind === "ranger" && id === TWENTY_FOUR_SECOND_RANGER) || (kind === "fighter" && id === THIRTY_SECOND_FIGHTER);
// the 24s ranger's spec, which a safety spec on a 6s spawn leaves no energy for
const skippedAfter = (safety: SafetySpec, { kind, id }: CombatNpcView) =>
  safety.used && kind === "ranger" && id === TWENTY_FOUR_SECOND_RANGER;

// returns whether the npc has spawned and is dying or gone
function diedOnce(m: AttackerApi, kind: "fighter" | "ranger", id: number): () => boolean {
  let spawned = false;
  return () => {
    const npc = m.game.combatNpcs.find((other) => other.kind === kind && other.id === id);
    spawned ||= npc !== undefined;
    return spawned && (npc === undefined || npc.dying);
  };
}

/**
 * Takes arrows, settles beside the ranger spawn to kill rangers and help kill fighters, the 6s spawns first, with a
 * safety spec on one after a very low first hit. Claw specs the 24s ranger (unless the safety spec went out), then
 * waits beside the fighter spawn to spec the 30s fighter. Unless an early runner was forced, the
 * main shrinks at 30.0, so the first call's style works on the last fighter through the call change. A forced runner
 * moves the last fighter into the second call, where it's still specced.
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
    // the main forces an early runner when the first runner goes south, and shrinks at 30.0 otherwise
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
