import { teammateScript, tile, type CombatNpcView, type PlayerApi, type ScriptSteps, type Tile } from "ba-sim";
import { fightCombatNpcs, type FightPlan, seenMoves, spawnedFrom, takeArrows } from "ba-sim/strats";
import { RUN_UP_WEST_START } from "ba-sim/tiles";

const NEAR_FIGHTER_SPAWN = tile(26, 45);
// when to click shrink-me-quick if first runner went s, to force early spawn
const SHRINK_CHECK = 17.4;
// only if spawn times weren't offset by forcing early runner
const LAST_FIGHTER_SPAWN = 30.0;
// the 36.0 spawn check, which a shrink landing on it pushes back 3 ticks
const WAVE_END_CHECK_TICK = 60;
const LAST_RUNNER = 3;
// how far the main runs southeast as the wave ends, to start the next wave from the lobby sooner (user)
const RUN_OFF = 4;
// the 18s and 24s fighters, by spawn order, which the main claw specs
const SPECCED_FIGHTERS = [3, 4];
// the main goes melee once the 12s fighter is up, ahead of the 18s spec, and leaves the rangers to the 2a from then
// (user)
const MELEE_FROM = 12.0;
const FIRST_CLAWED_SPAWN = 18.0;
const THIRTY_SECOND_FIGHTER = 5;
// in render distance of the last runner at the east trap, once the 24s fighter is down (user)
const WATCH_LAST_RUNNER = tile(30, 40);
const TICK = 0.6;

const isSpecced = ({ kind, id }: CombatNpcView) => kind === "fighter" && SPECCED_FIGHTERS.includes(id);
const twentyFourDown = (m: PlayerApi) =>
  m.game.combatNpcs.some(({ kind, id, dying }) => kind === "fighter" && id === SPECCED_FIGHTERS[1] && dying);

// the wave end tick the defender calls with the last runner's walk, e.g. "e 40.2"
function calledEnd(m: PlayerApi): number | null {
  const call = m.chatMessages.filter(({ role, text }) => role === "defender" && /^[se] \d+\.\d$/i.test(text)).at(-1);
  return call === undefined ? null : Math.round(Number(call.text.slice(2)) / TICK);
}

// a walkable tile up to RUN_OFF tiles southeast
function southeast(m: PlayerApi): Tile {
  const { x, y } = m.me.position;
  for (let off = RUN_OFF; off > 1; off--) {
    if (m.game.isWalkable(tile(x + off, y - off))) {
      return tile(x + off, y - off);
    }
  }
  return tile(x + 1, y - 1);
}

/**
 * Shrinks over the 36.0 check and queues a prayer box on the freeze's last tick. The box isn't guaranteed, but with only
 * the last runner alive nothing breaks it (user). Runs southeast a tick after the runner's chomp, or a tick before the
 * defender's called end when out of view, so the walk lands on the death.
 */
function* forceWaveEnd(m: PlayerApi): ScriptSteps {
  yield* m.waitUntil(() => m.game.tick >= WAVE_END_CHECK_TICK - 1);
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
  yield* m.startWalking(southeast(m));
}

// rangers once melee, and the 30s fighter until the 2a's claw spec lands on it
function leftToThe2a(m: PlayerApi, { kind, id, hitsplats }: CombatNpcView): boolean {
  const thirtySecond = kind === "fighter" && id === THIRTY_SECOND_FIGHTER && hitsplats.length === 0;
  return thirtySecond || (kind === "ranger" && m.time >= MELEE_FROM);
}

/**
 * Takes arrows, moves up to kill fighters, and helps kill rangers until the 12s spawn. Then keeps the melee gear on,
 * claw specs the 18s and 24s fighters, and claws the 30s fighter once the 2a's spec lands on it.
 * Forces an early runner reserve if first runner s.
 * Forces wave end if an early runner wasn't forced, from (30,40) to see the last runner once the 24s fighter is down.
 */
export default teammateScript({
  id: "w2-eggless-main",
  name: "W2 eggless main",
  role: "attacker",
  waves: [2],
  *run(m) {
    m.keepCalling();
    yield* takeArrows(m, RUN_UP_WEST_START);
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
    if (seenMoves(m, 1)[0] === "south") {
      yield* m.stall("shrink");
      yield* fightCombatNpcs(m, fighters);
      // let wave end naturally
    } else {
      // let second attacker spec the last fighter
      yield* fightCombatNpcs(m, { ...fighters, done: () => twentyFourDown(m) || m.time >= LAST_FIGHTER_SPAWN });
      const watching = m.time < LAST_FIGHTER_SPAWN;
      if (watching) {
        yield* m.startWalking(WATCH_LAST_RUNNER);
        yield* m.waitUntilTime(LAST_FIGHTER_SPAWN);
      }
      // the 2a claw specs the 30s fighter during the shrink (user)
      yield* m.stall("shrink");
      if (!watching) {
        yield* fightCombatNpcs(m, { ...fighters, done: () => m.game.tick >= WAVE_END_CHECK_TICK - 1 });
      }
      // hold the 36.0 check until the last death: 37.8 if last runner s, 40.2 otherwise
      yield* forceWaveEnd(m);
    }
  },
});
