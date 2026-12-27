import { attackerScript, tile, type CombatNpcView, type AttackerApi, type ScriptSteps } from "ba-sim";
import { fightCombatNpcs, ownFirstHit, SafetySpec, takeArrows, type FightPlan } from "ba-sim/utils/attacker";
import { waveTick } from "ba-sim/utils/basics";
import { lastChat } from "ba-sim/utils/calls";
import { runUpWest } from "ba-sim/utils/movement";
import { seenMoves, spawnedAt, spawnedFrom } from "ba-sim/utils/penance";
import { endWithLobbyWalk, lobbyWalk } from "ba-sim/utils/wave-end";
import { BY_THE_FIGHTER_SPAWN, RUN_UP_WEST_START } from "ba-sim/tiles";

// first fighter must die first so 18s fighter spawns on time
const FIRST_SPAWN = 6.0;
// when to click shrink-me-quick if first runner went s, to force early spawn
const SHRINK_CHECK = 17.4;
// only if spawn times weren't offset by forcing early runner
const LAST_FIGHTER_SPAWN = 30.0;
// shrinking over the 36.0 check pushes it back 3 ticks
const WAVE_END_CHECK_TICK = 60;
// spec 18s and 24s fighters (by spawn order)
const SPECCED_FIGHTERS = [3, 4];
// go melee once the 12s fighter is up to prep for the 18s spec, 2a handles rangers from here
const MELEE_FROM = 12.0;
const FIRST_CLAWED_SPAWN = 18.0;
// can see the last runner at the east trap from here, once the 24s fighter is dead
const WATCH_LAST_RUNNER = tile(30, 40);

const isSpecced = ({ kind, id }: CombatNpcView) => kind === "fighter" && SPECCED_FIGHTERS.includes(id);
// might not have enough spec energy for 18s fighter if 6s fighter needed it
const skippedAfter = (safety: SafetySpec, { id }: CombatNpcView) => safety.used && id === SPECCED_FIGHTERS[0];
const twentyFourDown = (m: AttackerApi) =>
  m.game.combatNpcs.some(({ kind, id, dying }) => kind === "fighter" && id === SPECCED_FIGHTERS[1] && dying);

const isSixSecond = (kind: CombatNpcView["kind"]) => (npc: CombatNpcView) =>
  npc.kind === kind && spawnedAt(npc, FIRST_SPAWN);

/**
 * Grab arrows, camp the fighter spawn, help with rangers until 12s. Go melee, claw spec 18s and 24s fighters.
 * If first runner is s, shrink early to force the last runner out. Otherwise 2a specs the 30s fighter and you force the
 * wave end from (30,40).
 */
export default attackerScript({
  id: "w2-eggless-main",
  name: "Eggless main",
  role: "attacker",
  waves: [2],
  formats: ["DuoAtt"],
  *run(m) {
    m.keepCalling();
    yield* takeArrows(m, RUN_UP_WEST_START);
    yield* runUpWest(m, BY_THE_FIGHTER_SPAWN);
    const safety = new SafetySpec(m, isSixSecond("fighter"));
    const fighters: FightPlan = {
      prefer: "fighter",
      first: isSixSecond("fighter"),
      home: BY_THE_FIGHTER_SPAWN,
      kiteTo: BY_THE_FIGHTER_SPAWN,
      loadout: (npc) => (safety.wants(npc) || spawnedFrom(npc, FIRST_CLAWED_SPAWN) ? "claws" : "bow"),
      spec: (npc) => safety.wants(npc) || (isSpecced(npc) && !skippedAfter(safety, npc)),
      specFirst: true,
      // no 18s spec, so claws go on for the 24s
      ready: () => (m.time >= (safety.used ? FIRST_CLAWED_SPAWN : MELEE_FROM) ? "claws" : "bow"),
      skip: (npc) => leftToThe2a(m, npc),
    };
    yield* fightCombatNpcs(m, { ...fighters, done: () => m.time >= SHRINK_CHECK });
    // first runner s will die 19.8 on nw food. shrink at 17.4 to push 18s spawn check back. if done correctly, last
    // runner spawns 19.8 instead of 24
    if (seenMoves(m, 1)[0] === "south") {
      yield* m.stall("shrink");
      // wave ends naturally
      yield* endWithLobbyWalk(m, fightCombatNpcs(m, fighters));
    } else {
      // let 2a spec the last fighter
      yield* fightCombatNpcs(m, { ...fighters, done: () => twentyFourDown(m) || m.time >= LAST_FIGHTER_SPAWN });
      const watching = m.time < LAST_FIGHTER_SPAWN;
      if (watching) {
        yield* m.startWalking(WATCH_LAST_RUNNER);
        yield* m.waitUntilTime(LAST_FIGHTER_SPAWN);
      }
      // 2a specs the 30s fighter during the shrink
      yield* m.expectedStall("shrink");
      if (!watching) {
        yield* fightCombatNpcs(m, { ...fighters, done: () => m.game.tick >= WAVE_END_CHECK_TICK - 2 });
      }
      // hold the 36.0 check until the last death: 37.8 if last runner s, 40.2 otherwise
      yield* forceWaveEnd(m);
    }
  },
});

const THIRTY_SECOND_FIGHTER = 5;

// leave rangers to the 2a once melee, the 6s ranger once you've hit it, and the 30s fighter until the 2a's spec lands
function leftToThe2a(m: AttackerApi, npc: CombatNpcView): boolean {
  const { kind, id, hitsplats } = npc;
  const thirtySecond = kind === "fighter" && id === THIRTY_SECOND_FIGHTER && hitsplats.length === 0;
  const sixHit = isSixSecond("ranger")(npc) && ownFirstHit(m, npc) !== null;
  return thirtySecond || sixHit || (kind === "ranger" && m.time >= MELEE_FROM);
}

/**
 * Start the lobby walk a tick before the shrink so you keep walking through it. Shrink over the 36.0 check, queue a
 * prayer box on its last tick.
 * Walk again a tick after the runner's chomp, or a tick before the def's called end if you can't see it.
 */
function* forceWaveEnd(m: AttackerApi): ScriptSteps {
  yield* m.waitUntil(() => m.game.tick >= WAVE_END_CHECK_TICK - 2);
  yield* m.send(lobbyWalk(m));
  yield* m.stall("shrink");
  yield* m.waitUntil(() => m.game.stallEndsOn !== null && m.game.tick >= m.game.stallEndsOn - 1);
  yield* m.send(m.clicks.prayer("Smite"));
  let chomped: number | null = null;
  yield* m.waitUntil(() => {
    chomped ??= m.game.runner(m.game.runnersTotal)?.dying === true ? m.game.tick : null;
    const end = calledEnd(m);
    const blindEnd = chomped === null && end !== null && m.game.tick >= end - 1;
    return (chomped !== null && m.game.tick > chomped) || blindEnd || m.game.runnersKilled === m.game.runnersTotal;
  });
  yield* m.send(lobbyWalk(m));
}

// the wave end def calls, e.g. "e 40.2"
function calledEnd(m: AttackerApi): number | null {
  const call = lastChat(m, /^[se] \d+\.\d$/i, { role: "defender" });
  return call === undefined ? null : waveTick(Number(call.text.slice(2)));
}
