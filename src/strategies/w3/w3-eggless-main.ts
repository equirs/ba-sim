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
// shrinking here pushes the 18s spawn check back, so reserve runners come early at 19.8 and 25.8
const SHRINK_AT = 17.4;
// 1t stall here moves the 30.0 spawn to 30.6
const MIND_SHIELD_AT = 29.4;
// spec 24s and 30s fighters (by spawn order)
const SPECCED_FIGHTERS = [4, 5];
// can see the trap, runner spawn and healers from here without bumping runners, so you know when to stop forcing
const IN_RENDER_RANGE = tile(33, 41);
// usual spawn times. claws stay on between attacks from the spawn before, 2a handles rangers from then
const SPECCED_SPAWNS = [24.0, 30.0];
const RANGERS_LEFT_FROM = 18.0;

const isSpecced = ({ kind, id }: CombatNpcView) => kind === "fighter" && SPECCED_FIGHTERS.includes(id);

/**
 * Grab arrows, camp the fighter spawn, help with rangers until 18s. Claw spec 24s and 30s fighters.
 * Shrink at 17.4 on s s to force early reserves. Mind shield at 29.4 on e e, unless def fixed it. No stalls if coll
 * isn't blocking.
 * Once fighters are done, move in to see runners and healers, force the wave end.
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
    // solo def needs reserves on time
    const stalls = collectorBlocksWest(m);
    if (stalls && firstTwoGo(m, "south")) {
      yield* m.stall("shrink");
    }
    yield* fightCombatNpcs(m, { ...fighters, done: () => m.time >= MIND_SHIELD_AT });
    // "e e fixed" means reserves are on time, no stall needed
    if (stalls && firstTwoGo(m, "east") && !heardChat(m, "e e fixed") && m.me.canStall("mind-shield")) {
      yield* m.stall("mind-shield");
    }
    yield* fightCombatNpcs(m, { ...fighters, done: lastFighterDead(m) });
    yield* m.startWalking(IN_RENDER_RANGE);
    yield* holdWaveEndCheck(m);
  },
});

// first two runners' moves if known, blocked w counts as e
function firstTwoGo(m: AttackerApi, direction: "south" | "east"): boolean {
  return [1, 2].every((id) => {
    const first = seenMoves(m, id)[0];
    return first !== undefined && (direction === "south" ? first === "south" : first !== "south");
  });
}

// whether the last fighter has spawned and is dying or gone
function lastFighterDead(m: AttackerApi): () => boolean {
  let spawned = false;
  return () => {
    const last = m.game.combatNpcs.find(({ kind, id }) => kind === "fighter" && id === m.game.fightersTotal);
    spawned ||= last !== undefined;
    return spawned && (last === undefined || last.dying);
  };
}
