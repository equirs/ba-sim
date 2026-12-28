import { attackerScript, tile, type AttackerApi, type CombatNpcView, type ScriptSteps } from "ba-sim";
import {
  bowFor,
  cleanUpAlong,
  cleanUpFrom,
  fightCombatNpcs,
  fightWestThenDarkBow,
  cleanUpBow,
  type WestFight,
} from "ba-sim/utils/attacker";
import { shootHealers, EAST_SIDE_CANNON, shootLeftovers } from "ba-sim/utils/cannon";
import { combatCleared, ownHitsKill, followsMe } from "ba-sim/utils/penance";
import { EAST_LAUNCHER, SAFE_ZONE } from "ba-sim/tiles";

const FIGHT: WestFight = {
  kind: "ranger",
  home: tile(16, 45),
  specs: [30.0, 36.0],
  lastSpawn: 48.0,
  // in range of both spawns, 42s ranger and fighter die here as main runs off
  darkBowTile: tile(16, 39),
  leaveForDarkBow: 37.8,
  latestLeave: 39.0,
  tagBeforeDarkBow: true,
};
// must leave the west for the cannon by now
const LEAVE_WEST = 50.4;
// shoot reds at healers once main capes
const SHOOT_FROM = 61.2;

/**
 * Grab arrows, run up west side, rangers first. Claw spec 30s and 36s rangers, finish the 42s spawns, tag and dark bow
 * the 48s ranger.
 * Clean up on the way to the cannon, shoot reds at healers.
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
    // 42s and 48s must die before you leave the west
    yield* fightCombatNpcs(a, {
      loadout: (npc) => bowFor(a, npc),
      chase: false,
      home: FIGHT.darkBowTile,
      kiteTo: FIGHT.darkBowTile,
      done: () => combatCleared(a) || a.time >= LEAVE_WEST,
    });
    yield* leaveWest(a);
    yield* cleanUpFrom(a, SAFE_ZONE, SHOOT_FROM);
    yield* fightCombatNpcs(a, {
      loadout: (npc) => bowFor(a, npc),
      done: () => combatCleared(a),
    });
    yield* a.waitUntilTime(SHOOT_FROM);
    yield* shootHealers(a, EAST_LAUNCHER);
    yield* shootLeftovers(a, EAST_SIDE_CANNON);
  },
});

// way out along the south of the cannons, out of healer los. can still dark bow anything following from the west
const WAY_OUT = tile(18, 30);
// once you're on this row, clicking the safe zone paths along the south
const TURN_EAST = 33;

// Run to the safe zone. If something is following, wait on the way for dark bow to be ready, keep shooting as you go.
function* leaveWest(a: AttackerApi): ScriptSteps {
  const following = () => a.game.combatNpcs.find((npc) => !npc.dying && followsMe(a, npc) && !ownHitsKill(a, npc));
  // xp drop comes a tick after the last shot, so start running before you know
  yield* a.startWalking(WAY_OUT);
  if (following() === undefined) {
    // click before you stop, an odd number of steps costs a tick
    yield* a.waitUntil(() => a.me.position.y <= TURN_EAST);
  } else {
    yield* a.waitUntilOn(WAY_OUT);
    yield* a.waitUntil(() => a.me.attackReadyOn <= a.tick + 1 || following() === undefined);
  }
  const loadout = (npc: CombatNpcView) => (npc.kind === "ranger" ? "dark-bow" : cleanUpBow(a, npc));
  yield* cleanUpAlong(a, SAFE_ZONE, { loadout });
}
