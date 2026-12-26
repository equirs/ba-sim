import { attackerScript, tile, type AttackerApi, type AttackStyle, type ScriptSteps } from "ba-sim";
import {
  drinkPotions,
  fightCombatNpcs,
  fightOne,
  meleeThenBlowpipe,
  switchTo,
  tag,
  type FightPlan,
} from "ba-sim/utils/attacker";
import { guessedCall } from "ba-sim/utils/calls";
import { forceCalled } from "ba-sim/utils/healer";
import { combatCleared, livingCombatNpc } from "ba-sim/utils/penance";
import { endWithLobbyWalk } from "ba-sim/utils/wave-end";
import { RUN_UP_WEST_START } from "ba-sim/tiles";

const NEAR_FIGHTER_SPAWN = tile(26, 45);
const SHRINK_AT = 30.0;
// a click that puts up the prayer box before the 36.0 check, for a "force" call
const FORCE_PRAYER_AT = 35.4;
// the check the wave ends on, which the eggs' kills make it to
const END_CHECK = 36.0;
// the 6s and 24s fighters, by spawn order
const SPECCED_FIGHTERS = [1, 4];

/**
 * Skips arrows and runs up the west side out of healer sight, readying the melee gear, then the blowpipe. Tags the 6s fighter with the blowpipe, then claw specs
 * it. Kills the other fighters with claw swipes, since it has no arrows, specs the 24s fighter as it spawns and shrinks at 30.0, so the call
 * stays. Guesses the next call with the 2a, since the coll is shooting then. On a "force" call, forces the end check.
 * Walks into the lobby as the wave ends.
 */
export default attackerScript({
  id: "w2-earlies-main",
  name: "Earlies main",
  role: "attacker",
  waves: [2],
  formats: ["DuoAtt"],
  *run(m) {
    m.keepCalling();
    const firstCall = yield* drinkPotions(m, readyGear(m), ["divine-super-combat"]);
    // the coll can't tell the next call while shooting, so the attackers guess it
    const call = guessedCall(m, firstCall);
    yield* m.waitUntil(() => m.me.position.x <= 26);
    yield* m.startWalking(NEAR_FIGHTER_SPAWN);
    yield* m.waitUntil(() => livingCombatNpc(m, "fighter", 1) !== undefined);
    const first = livingCombatNpc(m, "fighter", 1)!;
    yield* tag(m, first);
    yield* fightOne(m, first, { loadout: "claws", spec: true });
    const clawFighters: FightPlan = {
      prefer: "fighter",
      loadout: () => "claws",
      spec: (npc) => npc.kind === "fighter" && SPECCED_FIGHTERS.includes(npc.id),
      // the 24s fighter's spec comes before lingering fighters
      specFirst: true,
      call,
      home: NEAR_FIGHTER_SPAWN,
    };
    yield* fightCombatNpcs(m, { ...clawFighters, done: () => m.time >= SHRINK_AT });
    yield* m.expectedStall("shrink");
    yield* fightCombatNpcs(m, { ...clawFighters, done: () => combatCleared(m) });
    yield* endWithLobbyWalk(m, forceHealedRunner(m), { plannedEnd: END_CHECK, holds: () => forceCalled(m) });
  },
});

// starts the run-up in the melee gear, then switches to the blowpipe for the tag. Returns the first call.
function* readyGear(m: AttackerApi): ScriptSteps<AttackStyle> {
  yield* m.send(...switchTo(m, "claws", null), m.clicks.walk(RUN_UP_WEST_START));
  const firstCall = yield* m.hearCall();
  yield* meleeThenBlowpipe(m, firstCall);
  return firstCall;
}

// A healed runner dies after the 36.0 check, so the main forces the check onto its death. With everything else dead by
// then, a prayer box put up before the check holds it until the runner's death breaks it.
function* forceHealedRunner(m: AttackerApi): ScriptSteps {
  yield* m.waitUntil(() => forceCalled(m), Infinity);
  yield* m.waitUntilTime(FORCE_PRAYER_AT);
  yield* m.send(m.clicks.prayer("Smite"));
  yield* m.waitUntil(() => m.me.interfacesUp === 0, Infinity);
}
