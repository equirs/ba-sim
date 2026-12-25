import { attackerScript, tile, type AttackerApi, type CombatNpcView, type ScriptSteps } from "ba-sim";
import {
  bowFor,
  cleanUpAlong,
  cleanUpFrom,
  fightCombatNpcs,
  fightWestThenDarkBow,
  finishingBow,
  type WestFight,
} from "ba-sim/utils/attacker";
import { shootHealers, EAST_SIDE_CANNON, shootLeftovers } from "ba-sim/utils/cannon";
import { combatCleared, ownHitsKill } from "ba-sim/utils/penance";
import { EAST_LAUNCHER } from "ba-sim/tiles";

const FIGHT: WestFight = {
  kind: "ranger",
  home: tile(16, 45),
  // the rangers the 2nd attacker claw specs spawn then
  specs: [30.0, 36.0],
  lastSpawn: 48.0,
  // in range of both spawns, where the 42s ranger and fighter die as the main runs off
  darkBowTile: tile(16, 39),
  leaveForDarkBow: 37.8,
  latestLeave: 39.0,
  tagBeforeDarkBow: true,
};
// the latest the 2nd attacker fights from the west before heading for the cannon
const LEAVE_WEST = 50.4;
// the way out, along the south of the cannons and out of the healers' sight. A fighter or ranger following from the west
// is in sight and dark bow range of it.
const WAY_OUT = tile(18, 30);
// from this row on, a click on the safe zone paths along the south
const TURN_EAST = 33;
// south-west of the cannon, out of the 30s's and 36s's sight and the 60s's spawn range
const SAFE_ZONE = tile(36, 31);
// the 2nd attacker shoots reds at the healers once the main's cape stalls
const SHOOT_FROM = 61.2;

// Runs to the safe zone. With a fighter or ranger left that follows, it first waits on the way out for the dark bow's
// cooldown to shoot it, and shoots on along the way.
function* leaveWest(a: AttackerApi): ScriptSteps {
  const following = () =>
    a.game.combatNpcs.find((npc) => !npc.dying && npc.target === a.me.slot && !ownHitsKill(a, npc));
  // the last shot's XP drop shows a tick after it, so the run starts before the 2nd attacker knows
  yield* a.send(a.clicks.walk(WAY_OUT));
  if (following() === undefined) {
    // clicks on before it stops, since an odd number of steps would cost a walk tick
    yield* a.waitUntil(() => a.me.position.y <= TURN_EAST);
  } else {
    yield* a.waitUntilOn(WAY_OUT);
    yield* a.waitUntil(() => a.me.attackReadyOn <= a.tick + 1 || following() === undefined);
  }
  const loadout = (npc: CombatNpcView) => (npc.kind === "ranger" ? "dark-bow" : finishingBow(a, npc));
  yield* cleanUpAlong(a, SAFE_ZONE, { loadout });
}

/**
 * Wave 8 No X. Takes arrows and runs up the west side, killing rangers and helping with fighters, out of the healers'
 * sight in the first call. Claw specs the 30s and 36s rangers, finishes the 42s ranger and fighter, and tags then dark
 * bows the 48s ranger. Then cleans up on its way to the cannon and shoots reds at the healers.
 */
export default attackerScript({
  id: "w8-no-x-2a",
  name: "No X 2a",
  role: "attacker",
  waves: [8],
  formats: ["DuoAtt"],
  *run(a) {
    a.keepCalling();
    yield* fightWestThenDarkBow(a, FIGHT);
    // the 42s and 48s die before the 2nd attacker leaves the west
    yield* fightCombatNpcs(a, {
      loadout: (npc) => bowFor(a, npc),
      chase: false,
      home: FIGHT.darkBowTile,
      kiteTo: FIGHT.darkBowTile,
      done: () => combatCleared(a) || a.time >= LEAVE_WEST,
    });
    yield* leaveWest(a);
    yield* cleanUpFrom(a, SAFE_ZONE, SHOOT_FROM);
    // whatever is left gets chased down before the shots, or the wave can't end
    yield* fightCombatNpcs(a, {
      loadout: (npc) => bowFor(a, npc),
      done: () => combatCleared(a),
    });
    yield* a.waitUntilTime(SHOOT_FROM);
    yield* shootHealers(a, EAST_LAUNCHER);
    yield* shootLeftovers(a, EAST_SIDE_CANNON);
  },
});
