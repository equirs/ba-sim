import { teammateScript, tile, type CombatNpcView, type PlayerApi } from "ba-sim";
import { clawsBefore, fightCombatNpcs, takeArrows, type FightPlan } from "ba-sim/strats";
import { RUN_UP_WEST_START } from "ba-sim/tiles";

// beside the ranger spawn (18, 45), where a claw spec reaches it
const BY_THE_RANGER_SPAWN = tile(19, 45);
// beside the fighter spawn (24, 47), next to the main, where the 30s fighter gets the spec as it spawns
const BY_THE_FIGHTER_SPAWN = tile(23, 46);
// the specced spawns by spawn order, and their usual spawn times
const TWENTY_FOUR_SECOND_RANGER = 4;
const THIRTY_SECOND_FIGHTER = 5;
const SPECCED_SPAWNS = [24.0, 30.6];

const isSpecced = ({ kind, id }: CombatNpcView) =>
  (kind === "ranger" && id === TWENTY_FOUR_SECOND_RANGER) || (kind === "fighter" && id === THIRTY_SECOND_FIGHTER);

// returns whether the npc has spawned and is dying or gone
function diedOnce(m: PlayerApi, kind: "fighter" | "ranger", id: number): () => boolean {
  let spawned = false;
  return () => {
    const npc = m.game.combatNpcs.find((other) => other.kind === kind && other.id === id);
    spawned ||= npc !== undefined;
    return spawned && (npc === undefined || npc.dying);
  };
}

/**
 * Takes arrows, moves up beside the ranger spawn to kill rangers and help kill fighters. Claw specs the 24s ranger, then
 * waits beside the fighter spawn to spec the 30s fighter. Unless an early runner was forced, the main shrinks at 30.0, so the first call's style works on the
 * last fighter through the call change. A forced runner moves the last fighter into the second call, where it's still
 * specced.
 */
export default teammateScript({
  id: "w2-eggless-2a",
  name: "Eggless",
  role: "attacker",
  waves: [2],
  *run(m) {
    m.keepCalling();
    yield* takeArrows(m);
    yield* m.startWalking(RUN_UP_WEST_START);
    yield* m.waitUntil(() => m.me.position.x <= 26);
    yield* m.startWalking(BY_THE_RANGER_SPAWN);
    // the main forces an early runner when the first runner goes south, and shrinks at 30.0 otherwise
    const mainShrinksAtThirty = () => m.game.runner(1)?.freeMovements[0] !== "south";
    const plan: FightPlan = {
      prefer: "ranger",
      chase: true,
      loadout: (npc) => (isSpecced(npc) ? "claws" : "bow"),
      spec: isSpecced,
      specFirst: true,
      ready: clawsBefore(m, SPECCED_SPAWNS),
      swingThroughCallChange: (npc) => mainShrinksAtThirty() && npc.kind === "fighter" && isSpecced(npc),
    };
    yield* fightCombatNpcs(m, {
      ...plan,
      home: BY_THE_RANGER_SPAWN,
      done: diedOnce(m, "ranger", TWENTY_FOUR_SECOND_RANGER),
    });
    yield* fightCombatNpcs(m, { ...plan, home: BY_THE_FIGHTER_SPAWN });
  },
});
