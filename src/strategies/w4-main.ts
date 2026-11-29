import { teammateScript, tile, type CombatNpcView, type PlayerApi } from "ba-sim";
import {
  bowFor,
  clawsBefore,
  fightCombatNpcs,
  livingCombatNpc,
  spawnedFrom,
  SpecLures,
  takeArrows,
  withinClickRange,
  type FightPlan,
} from "ba-sim/strats";
import { RUN_UP_WEST_START } from "ba-sim/tiles";

// the recorded run-up's turn north, to the far west, out of the healer spawn's sight (user)
const RUN_UP_TURN = 5.4;
const WEST_OF_RANGER_SPAWN = tile(16, 44);
// beside the fighter spawn, out of the healer spawn's sight, where the main shields and waits for the 30s fighter
const BY_THE_FIGHTERS = tile(25, 46);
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
 * 30s and 36s fighters. When the healer calls "sh", walks in beside the fighter spawn and clicks the mind shield at 30.0.
 * Otherwise lures the 30s fighter with a bow tag from afar.
 */
export default teammateScript({
  id: "w4-main",
  name: "Standard main",
  role: "attacker",
  waves: [4],
  *run(m) {
    m.keepCalling();
    yield* takeArrows(m, RUN_UP_WEST_START);
    yield* m.waitUntilTime(RUN_UP_TURN);
    yield* m.startWalking(WEST_OF_RANGER_SPAWN);
    yield* m.waitUntil(() => withinClickRange(m, livingCombatNpc(m, "fighter", 1)));
    const plan: FightPlan = {
      prefer: "fighter",
      loadout: (npc) => (specced(npc) ? "claws" : bowFor(m, npc)),
      spec: specced,
      specFirst: true,
      ready: clawsBefore(m, SPECCED_SPAWNS),
      // a main who shields at 30.0 moves in for the spec instead (user)
      lures: new SpecLures(SPECCED_SPAWNS, () => healerAskedForShield(m)),
      home: WEST_OF_RANGER_SPAWN,
      // back to the spot between bow attacks, so the attackers never pull healers west
      kiteTo: WEST_OF_RANGER_SPAWN,
    };
    // only what's in bow range during the first call, so the main stays west
    const shieldAt = () => m.time >= LAST_HEALER_SPAWN || healerAskedForShield(m);
    yield* fightCombatNpcs(m, { ...plan, chase: false, done: shieldAt });
    const shields = healerAskedForShield(m) && m.me.canStall("mind-shield");
    // a main who shields fights from beside the fighter spawn from then on, for the claw specs (user)
    const rest = shields ? { ...plan, home: BY_THE_FIGHTERS, kiteTo: BY_THE_FIGHTERS } : plan;
    if (shields) {
      yield* fightCombatNpcs(m, { ...rest, done: () => m.time >= LAST_HEALER_SPAWN });
      yield* m.stall("mind-shield");
    }
    yield* fightCombatNpcs(m, { ...rest, chase: false, done: () => m.time >= CALL_CHANGE });
    yield* fightCombatNpcs(m, rest);
  },
});
