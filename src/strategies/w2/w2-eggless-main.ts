import { attackerScript, tile, type CombatNpcView, type AttackerApi, type ScriptSteps } from "ba-sim";
import { fightCombatNpcs, ownFirstHit, SafetySpec, takeArrows, type FightPlan } from "ba-sim/utils/attacker";
import { waveTick } from "ba-sim/utils/basics";
import { lastChat } from "ba-sim/utils/calls";
import { runUpWest } from "ba-sim/utils/movement";
import { seenMoves, spawnedAt, spawnedFrom } from "ba-sim/utils/penance";
import { endWithLobbyWalk, lobbyWalk } from "ba-sim/utils/wave-end";
import { RUN_UP_WEST_START } from "ba-sim/tiles";

// beside the fighter spawn (24, 47), where the main settles
const BY_THE_FIGHTER_SPAWN = tile(25, 46);
// the first fighter, which dies first so the 18s fighter spawns on time
const FIRST_SPAWN = 6.0;
// when to click shrink-me-quick if first runner went s, to force early spawn
const SHRINK_CHECK = 17.4;
// only if spawn times weren't offset by forcing early runner
const LAST_FIGHTER_SPAWN = 30.0;
// the 36.0 spawn check, which a shrink landing on it pushes back 3 ticks
const WAVE_END_CHECK_TICK = 60;
const LAST_RUNNER = 3;
// the 18s and 24s fighters, by spawn order, which the main claw specs
const SPECCED_FIGHTERS = [3, 4];
// the main goes melee once the 12s fighter is up, ahead of the 18s spec, and leaves the rangers to the 2a from then
const MELEE_FROM = 12.0;
const FIRST_CLAWED_SPAWN = 18.0;
const THIRTY_SECOND_FIGHTER = 5;
// in render distance of the last runner at the east trap, once the 24s fighter is down
const WATCH_LAST_RUNNER = tile(30, 40);

const isSpecced = ({ kind, id }: CombatNpcView) => kind === "fighter" && SPECCED_FIGHTERS.includes(id);
// the 18s spec, which a safety spec on a 6s spawn leaves no energy for
const skippedAfter = (safety: SafetySpec, { id }: CombatNpcView) => safety.used && id === SPECCED_FIGHTERS[0];
const twentyFourDown = (m: AttackerApi) =>
  m.game.combatNpcs.some(({ kind, id, dying }) => kind === "fighter" && id === SPECCED_FIGHTERS[1] && dying);

// the wave end tick the defender calls with the last runner's walk, e.g. "e 40.2"
function calledEnd(m: AttackerApi): number | null {
  const call = lastChat(m, /^[se] \d+\.\d$/i, { role: "defender" });
  return call === undefined ? null : waveTick(Number(call.text.slice(2)));
}

/**
 * Walks into the lobby a tick ahead of the shrink, which keeps the walk going through its freeze, so a wave the shrink
 * ends at 37.8 ends with the main walking. Shrinks over the 36.0 check and queues a prayer box on the freeze's last
 * tick. The box isn't guaranteed, but with only the last runner alive nothing breaks it. Walks again a tick after the
 * runner's chomp, or a tick before the defender's called end when out of view. The walk closes the box on the death, so
 * the wave ends with the main walking.
 */
function* forceWaveEnd(m: AttackerApi): ScriptSteps {
  yield* m.waitUntil(() => m.game.tick >= WAVE_END_CHECK_TICK - 2);
  yield* m.send(lobbyWalk(m));
  yield* m.stall("shrink");
  yield* m.waitUntil(() => m.game.stallEndsOn !== null && m.game.tick >= m.game.stallEndsOn - 1);
  yield* m.send(m.clicks.prayer("Smite"));
  let chomped: number | null = null;
  yield* m.waitUntil(() => {
    chomped ??= m.game.runner(LAST_RUNNER)?.dying === true ? m.game.tick : null;
    const end = calledEnd(m);
    const blindEnd = chomped === null && end !== null && m.game.tick >= end - 1;
    return (chomped !== null && m.game.tick > chomped) || blindEnd || m.game.runnersKilled === m.game.runnersTotal;
  });
  yield* m.send(lobbyWalk(m));
}

const isSixSecond = (kind: CombatNpcView["kind"]) => (npc: CombatNpcView) =>
  npc.kind === kind && spawnedAt(npc, FIRST_SPAWN);

// Rangers once melee, the 6s ranger once the main has hit it, and the 30s fighter until the 2a's claw spec lands on it.
// The 2a kills the 6s ranger while the main takes the 6s fighter.
function leftToThe2a(m: AttackerApi, npc: CombatNpcView): boolean {
  const { kind, id, hitsplats } = npc;
  const thirtySecond = kind === "fighter" && id === THIRTY_SECOND_FIGHTER && hitsplats.length === 0;
  const sixHit = isSixSecond("ranger")(npc) && ownFirstHit(m, npc) !== null;
  return thirtySecond || sixHit || (kind === "ranger" && m.time >= MELEE_FROM);
}

/**
 * Takes arrows, settles beside the fighter spawn to kill fighters, and helps kill rangers until the 12s spawn. The 6s
 * fighter goes first, with a safety spec after a very low first hit. Then keeps the melee gear on, claw specs the 18s
 * (unless the safety spec went out) and 24s fighters, and claws the 30s fighter once the 2a's spec lands on it.
 * Forces an early runner reserve if first runner s.
 * Forces wave end if an early runner wasn't forced, from (30,40) to see the last runner once the 24s fighter is down.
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
      // without the 18s spec, the claws go on for the 24s one
      ready: () => (m.time >= (safety.used ? FIRST_CLAWED_SPAWN : MELEE_FROM) ? "claws" : "bow"),
      skip: (npc) => leftToThe2a(m, npc),
    };
    yield* fightCombatNpcs(m, { ...fighters, done: () => m.time >= SHRINK_CHECK });
    // first runner s will die 19.8 on nw food. perform shrink at 17.4 to push 18s spawn check back.
    // if done correctly, last runner spawns 19.8 instead of 24
    if (seenMoves(m, 1)[0] === "south") {
      yield* m.stall("shrink");
      // the wave ends naturally
      yield* endWithLobbyWalk(m, fightCombatNpcs(m, fighters));
    } else {
      // let second attacker spec the last fighter
      yield* fightCombatNpcs(m, { ...fighters, done: () => twentyFourDown(m) || m.time >= LAST_FIGHTER_SPAWN });
      const watching = m.time < LAST_FIGHTER_SPAWN;
      if (watching) {
        yield* m.startWalking(WATCH_LAST_RUNNER);
        yield* m.waitUntilTime(LAST_FIGHTER_SPAWN);
      }
      // the 2a claw specs the 30s fighter during the shrink
      yield* m.expectedStall("shrink");
      if (!watching) {
        yield* fightCombatNpcs(m, { ...fighters, done: () => m.game.tick >= WAVE_END_CHECK_TICK - 2 });
      }
      // hold the 36.0 check until the last death: 37.8 if last runner s, 40.2 otherwise
      yield* forceWaveEnd(m);
    }
  },
});
