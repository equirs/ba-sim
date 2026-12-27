import { attackerScript, tile, type AttackerApi, type ScriptSteps } from "ba-sim";
import { fightCombatNpcs, fightWest, inSpawnSight, tagSixFirst } from "ba-sim/utils/attacker";
import { TICK } from "ba-sim/utils/basics";
import { heardChat } from "ba-sim/utils/calls";
import { shootDuringStall, WEST_SIDE_CANNON, shootLeftovers } from "ba-sim/utils/cannon";
import { TEN_RUN_UP } from "ba-sim/utils/movement";
import { combatCleared } from "ba-sim/utils/penance";
import { WEST_CANNON, WEST_LAUNCHER } from "ba-sim/tiles";

// stay out of healer spawn los until all healers are out
const FIGHT = {
  kind: "ranger",
  home: tile(16, 45),
  specs: [36.0, 42.0],
  runUp: TEN_RUN_UP,
  offLimits: inSpawnSight,
} as const;

/**
 * Run up west side, rangers first, out of healer los. Claw spec 36s and 42s rangers, clean up, go to the cannon.
 * Shoot a red at 55.8 if coll calls "1", then shoot during main's cape.
 */
export default attackerScript({
  id: "w10-x-69s-2a",
  name: "X 69s 2a",
  role: "attacker",
  waves: [10],
  formats: ["DuoAtt"],
  *run(a) {
    a.keepCalling();
    yield* fightWest(a, { ...FIGHT, ...tagSixFirst(a, "ranger") }, { done: () => rangersDone(a) });
    yield* fightCombatNpcs(a, { chase: true, offLimits: inSpawnSight, done: () => combatCleared(a) });
    yield* a.walkTo(WEST_CANNON);
    yield* a.send(a.clicks.openLauncher(WEST_LAUNCHER));
    yield* oneShot(a);
    yield* shootDuringStall(a, WEST_LAUNCHER);
    yield* fightCombatNpcs(a, { chase: true, offLimits: inSpawnSight, done: () => combatCleared(a) });
    yield* shootLeftovers(a, WEST_SIDE_CANNON);
  },
});

const LAST_SPAWN = 42.0;

function rangersDone(a: AttackerApi): boolean {
  return a.time >= LAST_SPAWN + TICK && !a.game.combatNpcs.some(({ kind, dying }) => kind === "ranger" && !dying);
}

// coll calls this if they loaded 5 reds, so you get a shot before the cape
const ONE_SHOT_CALL = "1";
const ONE_SHOT = 55.8;

function* oneShot(a: AttackerApi): ScriptSteps {
  if (!heardChat(a, ONE_SHOT_CALL, { role: "collector" }) || a.time > ONE_SHOT) {
    return;
  }
  yield* a.waitUntilTime(ONE_SHOT);
  yield* a.shoot(WEST_LAUNCHER, "red", "healer");
}
