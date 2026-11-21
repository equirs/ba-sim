import { teammateScript, tile, type CombatNpcView, type PlayerApi } from "ba-sim";
import { fightCombatNpcs, holdWaveEndCheck, spawnedFrom, takeArrows, type FightPlan } from "ba-sim/strats";
import { RUN_UP_WEST_START } from "ba-sim/tiles";

const NEAR_FIGHTER_SPAWN = tile(26, 45);
// when to click shrink-me-quick if first runner went s, to force early spawn
const SHRINK_CHECK = 17.4;
// only if spawn times weren't offset by forcing early runner
const LAST_FIGHTER_SPAWN = 30.0;
// the 36.0 spawn check, which a shrink landing on it pushes back 3 ticks
const WAVE_END_CHECK_TICK = 60;
// the 18s and 24s fighters, by spawn order, which the main claw specs
const SPECCED_FIGHTERS = [3, 4];
// the main goes melee once the 12s fighter is up, ahead of the 18s spec, and leaves the rangers to the 2a from then
// (user)
const MELEE_FROM = 12.0;
const FIRST_CLAWED_SPAWN = 18.0;
const THIRTY_SECOND_FIGHTER = 5;

const isSpecced = ({ kind, id }: CombatNpcView) => kind === "fighter" && SPECCED_FIGHTERS.includes(id);

// rangers once melee, and the 30s fighter until the 2a's claw spec lands on it
function leftToThe2a(m: PlayerApi, { kind, id, hitsplats }: CombatNpcView): boolean {
  const thirtySecond = kind === "fighter" && id === THIRTY_SECOND_FIGHTER && hitsplats.length === 0;
  return thirtySecond || (kind === "ranger" && m.time >= MELEE_FROM);
}

/**
 * Takes arrows, moves up to kill fighters, and helps kill rangers until the 12s spawn. Then keeps the melee gear on,
 * claw specs the 18s and 24s fighters, and claws the 30s fighter once the 2a's spec lands on it.
 * Forces an early runner reserve if first runner s.
 * Forces wave end if an early runner wasn't forced.
 */
export default teammateScript({
  id: "w2-eggless-main",
  name: "W2 eggless main",
  role: "attacker",
  waves: [2],
  *run(m) {
    m.keepCalling();
    yield* takeArrows(m);
    yield* m.startWalking(RUN_UP_WEST_START);
    yield* m.waitUntil(() => m.me.position.x <= 26);
    yield* m.startWalking(NEAR_FIGHTER_SPAWN);
    const fighters: FightPlan = {
      prefer: "fighter",
      loadout: (npc) => (spawnedFrom(npc, FIRST_CLAWED_SPAWN) ? "claws" : "bow"),
      spec: isSpecced,
      specFirst: true,
      ready: () => (m.time >= MELEE_FROM ? "claws" : "bow"),
      skip: (npc) => leftToThe2a(m, npc),
    };
    yield* fightCombatNpcs(m, { ...fighters, chase: true, home: tile(24, 44), done: () => m.time >= SHRINK_CHECK });
    // first runner s will die 19.8 on nw food. perform shrink at 17.4 to push 18s spawn check back.
    // if done correctly, last runner spawns 19.8 instead of 24
    if (m.game.runner(1)?.freeMovements[0] === "south") {
      yield* m.stall("shrink");
      yield* fightCombatNpcs(m, fighters);
      // let wave end naturally
    } else {
      // let second attacker spec the last fighter
      yield* fightCombatNpcs(m, { ...fighters, done: () => m.time >= LAST_FIGHTER_SPAWN });
      yield* m.stall("shrink");
      // shrink over the 36.0 check, then hold it until the last death: 37.8 if last runner s, 40.2 otherwise
      yield* fightCombatNpcs(m, { ...fighters, done: () => m.game.tick >= WAVE_END_CHECK_TICK - 1 });
      yield* m.stall("shrink");
      yield* holdWaveEndCheck(m);
    }
  },
});
