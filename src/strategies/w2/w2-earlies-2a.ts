import { teammateScript, tile, type CombatNpcView } from "ba-sim";
import { clawsBefore, fightCombatNpcs, SafetySpec, takeArrows } from "ba-sim/utils/attacker";
import { guessedCall, hearStyle } from "ba-sim/utils/calls";
import { spawnedAt } from "ba-sim/utils/penance";
import { RUN_UP_WEST_START } from "ba-sim/tiles";

const NEAR_RANGER_SPAWN = tile(26, 45);
const THIRTY_SECOND_FIGHTER = 5;
// the specced spawns: the 24s ranger and the 30s fighter, which spawns on 30.6
const SPECCED_SPAWNS = [24.0, 30.6];
const TWENTY_FOUR_SECOND_RANGER = 4;
const isClawSpecced = ({ kind, id }: CombatNpcView) =>
  (kind === "ranger" && id === TWENTY_FOUR_SECOND_RANGER) || (kind === "fighter" && id === THIRTY_SECOND_FIGHTER);
// the 6s ranger, which gets a safety spec after a very low first hit
const SIX_SECOND_SPAWN = 6.0;
// the 24s ranger's spec, which the safety spec leaves no energy for
const skippedAfter = (safety: SafetySpec, { kind, id }: CombatNpcView) =>
  safety.used && kind === "ranger" && id === TWENTY_FOUR_SECOND_RANGER;

/**
 * Takes arrows, kills rangers and shoots lingering fighters. Claw specs the 6s ranger after a very low first hit, else
 * the 24s ranger, and the 30s fighter on its spawn, whose call stays until 32.4 since the main shrinks at 30.0. Guesses the next call with the main if penance
 * outlive it, since the coll is shooting then.
 */
export default teammateScript({
  id: "w2-earlies-2a",
  name: "Earlies 2a",
  role: "attacker",
  waves: [2],
  formats: ["DuoAtt"],
  *run(m) {
    // the 2a calls before taking arrows in earlies
    m.keepCalling({ firstCall: "asap" });
    yield* takeArrows(m, RUN_UP_WEST_START);
    yield* m.waitUntil(() => m.me.position.x <= 26);
    yield* m.startWalking(NEAR_RANGER_SPAWN);
    // the coll can't tell the next call while shooting, so the attackers guess it
    const call = guessedCall(m, yield* hearStyle(m));
    const safety = new SafetySpec(m, (npc) => npc.kind === "ranger" && spawnedAt(npc, SIX_SECOND_SPAWN));
    yield* fightCombatNpcs(m, {
      prefer: "ranger",
      loadout: (npc) => (safety.wants(npc) || isClawSpecced(npc) ? "claws" : "bow"),
      spec: (npc) => safety.wants(npc) || (isClawSpecced(npc) && !skippedAfter(safety, npc)),
      // the 30s fighter's spec comes before lingering penance
      specFirst: true,
      call,
      ready: () => clawsBefore(m, safety.used ? SPECCED_SPAWNS.slice(1) : SPECCED_SPAWNS)(),
      swingThroughCallChange: ({ kind, id }) => kind === "fighter" && id === THIRTY_SECOND_FIGHTER,
      home: tile(24, 44),
    });
  },
});
