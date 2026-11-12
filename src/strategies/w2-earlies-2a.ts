import { teammateScript, tile } from "ba-sim";
import { fightCombatNpcs, takeArrows } from "ba-sim/strats";
import { RUN_UP_WEST_START } from "ba-sim/tiles";

const NEAR_RANGER_SPAWN = tile(26, 45);
const isClawSpecced = ({ kind, id }: { kind: string; id: number }) =>
  (kind === "ranger" && id === 4) || (kind === "fighter" && id === 5);

/**
 * Takes arrows, kills rangers and helps the main finish the 12s and 18s fighters. Claw specs the 24s ranger and the 30s
 * fighter, whose call stays since the main shrinks at 30.0.
 */
export default teammateScript({
  id: "w2-earlies-2a",
  name: "W2 earlies 2a",
  role: "attacker",
  waves: [2],
  *run(m) {
    m.keepCalling();
    yield* takeArrows(m);
    yield* m.startWalking(RUN_UP_WEST_START);
    yield* m.waitUntil(() => m.me.position.x <= 26);
    yield* m.startWalking(NEAR_RANGER_SPAWN);
    yield* fightCombatNpcs(m, {
      prefer: "ranger",
      loadout: (npc) => (isClawSpecced(npc) ? "claws" : "bow"),
      spec: isClawSpecced,
      home: tile(24, 44),
    });
  },
});
