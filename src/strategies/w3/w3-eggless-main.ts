import { attackerScript, tile, type CombatNpcView, type AttackerApi } from "ba-sim";
import { clawsBefore, fightCombatNpcs, takeArrows, type FightPlan } from "ba-sim/utils/attacker";
import { heardChat } from "ba-sim/utils/calls";
import { collectorBlocksWest } from "ba-sim/utils/defender";
import { runUpWest } from "ba-sim/utils/movement";
import { seenMoves } from "ba-sim/utils/penance";
import { holdWaveEndCheck } from "ba-sim/utils/wave-end";
import { RUN_UP_WEST_START } from "ba-sim/tiles";

const NEAR_FIGHTER_SPAWN = tile(26, 45);
const FIGHTER_WAIT = tile(24, 44);
// a shrink then pushes the 18s spawn check back, so the reserve runners spawn early, at 19.8 and 25.8
const SHRINK_AT = 17.4;
// a 1-tick stall then moves the 30.0 spawn to 30.6
const MIND_SHIELD_AT = 29.4;
// the 24s and 30s fighters, by spawn order, which the main claw specs
const SPECCED_FIGHTERS = [4, 5];
const LAST_FIGHTER = 5;
// in render range of the trap, the runner spawn and the healers, west of the runners' way to the trap, so the main sees
// when the last penance will die and stops forcing
const IN_RENDER_RANGE = tile(33, 41);
// the specced fighters' usual spawn times. The claws go on between attacks from the spawn before, and the rangers are
// left to the 2a from then
const SPECCED_SPAWNS = [24.0, 30.0];
const RANGERS_LEFT_FROM = 18.0;

const isSpecced = ({ kind, id }: CombatNpcView) => kind === "fighter" && SPECCED_FIGHTERS.includes(id);

// the first two runners' first movements, where known; a blocked west counts as east
function firstTwoGo(m: AttackerApi, direction: "south" | "east"): boolean {
  return [1, 2].every((id) => {
    const first = seenMoves(m, id)[0];
    return first !== undefined && (direction === "south" ? first === "south" : first !== "south");
  });
}

// returns whether the last fighter has spawned and is dying or gone
function lastFighterDead(m: AttackerApi): () => boolean {
  let spawned = false;
  return () => {
    const last = m.game.combatNpcs.find(({ kind, id }) => kind === "fighter" && id === LAST_FIGHTER);
    spawned ||= last !== undefined;
    return spawned && (last === undefined || last.dying);
  };
}

/**
 * Takes arrows, moves up to bow fighters, and helps kill rangers until the 18s spawn. Claw specs the 24s and 30s
 * fighters, with the claws on ahead of each. Shrinks at 17.4 when the first two runners went south, to force early
 * reserve runners, and stalls a tick at 29.4 with the mind shield when both went east, unless the defender fixed it.
 * Neither stalls without the collector blocking west runners. Never shrinks at 30.0. Once the 30s fighter dies, moves in to render the healers and runners, and holds the wave end
 * check with forcing items until the last death.
 */
export default attackerScript({
  id: "w3-eggless-main",
  name: "Eggless main",
  role: "attacker",
  waves: [3],
  formats: ["DuoAtt"],
  *run(m) {
    m.keepCalling();
    yield* takeArrows(m, RUN_UP_WEST_START);
    yield* runUpWest(m, NEAR_FIGHTER_SPAWN);
    const fighters: FightPlan = {
      prefer: "fighter",
      chase: true,
      home: FIGHTER_WAIT,
      loadout: (npc) => (isSpecced(npc) ? "claws" : "bow"),
      spec: isSpecced,
      specFirst: true,
      ready: clawsBefore(m, SPECCED_SPAWNS),
      skip: (npc) => npc.kind === "ranger" && m.time >= RANGERS_LEFT_FROM,
    };
    yield* fightCombatNpcs(m, { ...fighters, done: () => m.time >= SHRINK_AT });
    // the solo defender's blocks need the reserves on time
    const stalls = collectorBlocksWest(m);
    if (stalls && firstTwoGo(m, "south")) {
      yield* m.stall("shrink");
    }
    yield* fightCombatNpcs(m, { ...fighters, done: () => m.time >= MIND_SHIELD_AT });
    // the defender's "e e fixed" gets the reserves out on time without the stall
    if (stalls && firstTwoGo(m, "east") && !heardChat(m, "e e fixed") && m.me.canStall("mind-shield")) {
      yield* m.stall("mind-shield");
    }
    yield* fightCombatNpcs(m, { ...fighters, done: lastFighterDead(m) });
    yield* m.send(m.clicks.walk(IN_RENDER_RANGE));
    yield* holdWaveEndCheck(m);
  },
});
