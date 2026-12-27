import { attackerScript, tile, type CombatNpcView } from "ba-sim";
import { clawsBefore, fightCombatNpcs, SafetySpec, takeArrows } from "ba-sim/utils/attacker";
import { guessedCall } from "ba-sim/utils/calls";
import { spawnedAt } from "ba-sim/utils/penance";
import { RUN_UP_WEST_START } from "ba-sim/tiles";

const NEAR_RANGER_SPAWN = tile(26, 45);
const THIRTY_SECOND_FIGHTER = 5;
// spec 24s ranger and 30s fighter
const SPECCED_SPAWNS = [24.0, 30.0];
const TWENTY_FOUR_SECOND_RANGER = 4;
const isClawSpecced = ({ kind, id }: CombatNpcView) =>
  (kind === "ranger" && id === TWENTY_FOUR_SECOND_RANGER) || (kind === "fighter" && id === THIRTY_SECOND_FIGHTER);
// 6s ranger might require a claw spec if bow tag noodles
const SIX_SECOND_SPAWN = 6.0;
// might not have enough spec energy for 24s ranger if 6s ranger needed it
const skippedAfter = (safety: SafetySpec, { kind, id }: CombatNpcView) =>
  safety.used && kind === "ranger" && id === TWENTY_FOUR_SECOND_RANGER;

/**
 * Take arrows, kill rangers, shoot lingering fighters to help main. Claw spec 24s ranger and 30s fighter with extended first call.
 */
export default attackerScript({
  id: "w2-earlies-2a",
  name: "Earlies 2a",
  role: "attacker",
  waves: [2],
  formats: ["DuoAtt"],
  *run(m) {
    // nice to have 2a call before taking arrows for earlies
    m.keepCalling({ firstCall: "asap" });
    yield* takeArrows(m, RUN_UP_WEST_START);
    yield* m.waitUntil(() => m.me.position.x <= 26);
    yield* m.startWalking(NEAR_RANGER_SPAWN);
    // may need to guess if penance survive and coll is shooting as call changes
    const call = guessedCall(m, yield* m.hearCall());
    const safety = new SafetySpec(m, (npc) => npc.kind === "ranger" && spawnedAt(npc, SIX_SECOND_SPAWN));
    yield* fightCombatNpcs(m, {
      prefer: "ranger",
      loadout: (npc) => (safety.wants(npc) || isClawSpecced(npc) ? "claws" : "bow"),
      spec: (npc) => safety.wants(npc) || (isClawSpecced(npc) && !skippedAfter(safety, npc)),
      // must prio the 30s fighter spec
      specFirst: true,
      call,
      ready: () => clawsBefore(m, safety.used ? SPECCED_SPAWNS.slice(1) : SPECCED_SPAWNS)(),
      swingThroughCallChange: ({ kind, id }) => kind === "fighter" && id === THIRTY_SECOND_FIGHTER,
      home: tile(24, 44),
    });
  },
});
