import { teammateScript, tile, type CombatNpcView, type PlayerApi } from "ba-sim";
import {
  bowFor,
  clawsBefore,
  fightCombatNpcs,
  livingCombatNpc,
  spawnedFrom,
  takeArrows,
  withinClickRange,
  type FightPlan,
} from "ba-sim/strats";
import { RUN_UP_WEST_START } from "ba-sim/tiles";

// the recorded run-up's turn north, to the far west, out of the healer spawn's sight (user)
const RUN_UP_TURN = 5.4;
const WEST_OF_RANGER_SPAWN = tile(16, 44);
// the last healer spawns then, and the last call change follows
const LAST_HEALER_SPAWN = 30.0;
const CALL_CHANGE = 30.6;
// the fighters the main claw specs spawn from then, the 30s and 36s (user)
const SPECCED_SPAWNS = [30.0, 36.0];

const specced = (npc: CombatNpcView) => npc.kind === "fighter" && spawnedFrom(npc, SPECCED_SPAWNS[0]!);

// the healer's chat call for a 1-tick stall at 30.0, which keeps the first call for its food on the 30s healer (user)
function healerAskedForShield(m: PlayerApi): boolean {
  return m.chatMessages.some(({ role, text }) => role === "healer" && /^sh$/i.test(text));
}

/**
 * Takes arrows and kills fighters from the far west, out of the healer spawn's sight, bowing them and claw speccing the
 * 30s and 36s fighters. Clicks the mind shield at 30.0 when the healer calls "sh".
 */
export default teammateScript({
  id: "w4-main",
  name: "Standard main",
  role: "attacker",
  waves: [4],
  *run(m) {
    m.keepCalling();
    yield* takeArrows(m);
    yield* m.startWalking(RUN_UP_WEST_START);
    yield* m.waitUntilTime(RUN_UP_TURN);
    yield* m.startWalking(WEST_OF_RANGER_SPAWN);
    yield* m.waitUntil(() => withinClickRange(m, livingCombatNpc(m, "fighter", 1)));
    const plan: FightPlan = {
      prefer: "fighter",
      loadout: (npc) => (specced(npc) ? "claws" : bowFor(m, npc)),
      spec: specced,
      specFirst: true,
      ready: clawsBefore(m, SPECCED_SPAWNS),
      home: WEST_OF_RANGER_SPAWN,
      // back to the spot between bow attacks, so the attackers never pull healers west
      kiteTo: WEST_OF_RANGER_SPAWN,
    };
    // only what's in bow range during the first call, so the main stays west
    yield* fightCombatNpcs(m, { ...plan, chase: false, done: () => m.time >= LAST_HEALER_SPAWN });
    if (healerAskedForShield(m) && m.me.canStall("mind-shield")) {
      yield* m.stall("mind-shield");
    }
    yield* fightCombatNpcs(m, { ...plan, chase: false, done: () => m.time >= CALL_CHANGE });
    yield* fightCombatNpcs(m, plan);
  },
});
