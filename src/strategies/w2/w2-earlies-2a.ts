import { teammateScript, tile } from "ba-sim";
import { clawsBefore, fightCombatNpcs, guessedCall, hearStyle, takeArrows } from "ba-sim/strats";
import { RUN_UP_WEST_START } from "ba-sim/tiles";

const NEAR_RANGER_SPAWN = tile(26, 45);
const THIRTY_SECOND_FIGHTER = 5;
// the specced spawns: the 24s ranger and the 30s fighter, which spawns on 30.6
const SPECCED_SPAWNS = [24.0, 30.6];
const isClawSpecced = ({ kind, id }: { kind: string; id: number }) =>
  (kind === "ranger" && id === 4) || (kind === "fighter" && id === THIRTY_SECOND_FIGHTER);

/**
 * Takes arrows, kills rangers and shoots lingering fighters. Claw specs the 24s ranger, and the 30s fighter on its
 * spawn, whose call stays until 32.4 since the main shrinks at 30.0. Guesses the next call with the main if penance
 * outlive it, since the coll is shooting then.
 */
export default teammateScript({
  id: "w2-earlies-2a",
  name: "W2 Earlies 2a",
  role: "attacker",
  waves: [2],
  *run(m) {
    // the 2a calls before taking arrows in earlies (user)
    m.keepCalling({ firstCall: "asap" });
    yield* takeArrows(m, RUN_UP_WEST_START);
    yield* m.waitUntil(() => m.me.position.x <= 26);
    yield* m.startWalking(NEAR_RANGER_SPAWN);
    // the coll can't tell the next call while shooting, so the attackers guess it (user)
    const call = guessedCall(m, yield* hearStyle(m));
    yield* fightCombatNpcs(m, {
      prefer: "ranger",
      loadout: (npc) => (isClawSpecced(npc) ? "claws" : "bow"),
      spec: isClawSpecced,
      // the 30s fighter's spec comes before lingering penance (user)
      specFirst: true,
      call,
      ready: clawsBefore(m, SPECCED_SPAWNS),
      swingThroughCallChange: ({ kind, id }) => kind === "fighter" && id === THIRTY_SECOND_FIGHTER,
      home: tile(24, 44),
    });
  },
});
