import { teammateScript, tile } from "ba-sim";
import {
  fightCombatNpcs,
  fightOne,
  hearStyle,
  livingCombatNpc,
  meleeThenBlowpipe,
  switchTo,
  tag,
  type FightPlan,
} from "ba-sim/strats";
import { RUN_UP_WEST_START } from "ba-sim/tiles";

const NEAR_FIGHTER_SPAWN = tile(26, 45);
const SHRINK_AT = 30.0;
// the 6s and 24s fighters, by spawn order
const SPECCED_FIGHTERS = [1, 4];

/**
 * Skips arrows and runs up the west side out of healer sight, readying the melee gear, then the blowpipe. Tags the 6s fighter with the blowpipe, then claw specs
 * it. Kills the other fighters with claw swipes, specs the 24s fighter and shrinks at 30.0, so the call stays.
 */
export default teammateScript({
  id: "w2-earlies-main",
  name: "W2 earlies main",
  role: "attacker",
  waves: [2],
  *run(m) {
    m.keepCalling();
    yield* m.send(...switchTo(m, "claws", null), m.clicks.walk(RUN_UP_WEST_START));
    yield* meleeThenBlowpipe(m, yield* hearStyle(m));
    yield* m.waitUntil(() => m.me.position.x <= 26);
    yield* m.startWalking(NEAR_FIGHTER_SPAWN);
    yield* m.waitUntil(() => livingCombatNpc(m, "fighter", 1) !== undefined);
    const first = livingCombatNpc(m, "fighter", 1)!;
    yield* tag(m, first);
    yield* fightOne(m, first, { loadout: "claws", spec: true });
    const clawFighters: FightPlan = {
      prefer: "fighter",
      loadout: () => "claws",
      spec: (npc) => npc.kind === "fighter" && SPECCED_FIGHTERS.includes(npc.id),
      home: NEAR_FIGHTER_SPAWN,
    };
    yield* fightCombatNpcs(m, { ...clawFighters, done: () => m.time >= SHRINK_AT });
    yield* m.stall("shrink");
    yield* fightCombatNpcs(m, clawFighters);
  },
});
