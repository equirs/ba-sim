import { attackerScript, tile, type AttackerApi, type ScriptSteps } from "ba-sim";
import { fightCombatNpcs, fightWest, inSpawnSight, tagSpawnFirst } from "ba-sim/utils/attacker";
import { TICK } from "ba-sim/utils/basics";
import { heardChat } from "ba-sim/utils/calls";
import { shootDuringStall, WEST_SIDE_CANNON, shootLeftovers } from "ba-sim/utils/cannon";
import { TEN_RUN_UP } from "ba-sim/utils/movement";
import { combatCleared } from "ba-sim/utils/penance";
import { WEST_CANNON, WEST_LAUNCHER } from "ba-sim/tiles";

// the 6s ranger, which the 2a clicks to tag at 9.0 so it doesn't wander off to a teammate
const SIX_RANGER = { kind: "ranger", spawn: 6.0, at: 9.0 } as const;
// the 2a never enters the healer spawn's sight while healers are still to spawn
const FIGHT = {
  kind: "ranger",
  home: tile(16, 45),
  specs: [36.0, 42.0],
  runUp: TEN_RUN_UP,
  offLimits: inSpawnSight,
} as const;
const LAST_SPAWN = 42.0;
// the collector's call for the 2nd attacker's shot before the cape, with 5 reds loaded
const ONE_SHOT_CALL = "1";
const ONE_SHOT = 55.8;

/**
 * Wave 10 X. Runs up the west side and fights rangers out of the healers' sight, claw speccing the 36s and 42s. Cleans
 * up any fighter or ranger left, then goes to the cannon. Fires a red at 55.8 when the collector calls "1", and shoots
 * during the main's cape stall.
 */
export default attackerScript({
  id: "w10-x-69s-2a",
  name: "X 69s 2a",
  role: "attacker",
  waves: [10],
  formats: ["DuoAtt"],
  *run(a) {
    a.keepCalling();
    yield* fightWest(a, { ...FIGHT, ...tagSpawnFirst(a, SIX_RANGER) }, { done: () => rangersDone(a) });
    yield* fightCombatNpcs(a, { chase: true, offLimits: inSpawnSight, done: () => combatCleared(a) });
    yield* a.walkTo(WEST_CANNON);
    yield* a.send(a.clicks.openLauncher(WEST_LAUNCHER));
    yield* oneShot(a);
    yield* shootDuringStall(a, WEST_LAUNCHER);
    // anything spawned late still has to die for the wave to end
    yield* fightCombatNpcs(a, { chase: true, offLimits: inSpawnSight, done: () => combatCleared(a) });
    yield* shootLeftovers(a, WEST_SIDE_CANNON);
  },
});

function rangersDone(a: AttackerApi): boolean {
  return a.time >= LAST_SPAWN + TICK && !a.game.combatNpcs.some(({ kind, dying }) => kind === "ranger" && !dying);
}

function* oneShot(a: AttackerApi): ScriptSteps {
  if (!heardChat(a, ONE_SHOT_CALL, { role: "collector" }) || a.time > ONE_SHOT) {
    return;
  }
  yield* a.waitUntilTime(ONE_SHOT);
  yield* a.shoot(WEST_LAUNCHER, "red", "healer");
}
