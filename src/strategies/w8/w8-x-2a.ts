import {
  chebyshev,
  sameTile,
  teammateScript,
  TICK,
  tile,
  waveTick,
  type PlayerApi,
  type ScriptSteps,
  type Tile,
} from "ba-sim";
import {
  attackOnce,
  BOW_RANGE,
  combatCleared,
  fightCombatNpcs,
  fightOne,
  fightWest,
  follows,
  lastPenanceLeft,
  livingSpawnedFrom,
  readyLoadout,
  rpHealerOn,
  RP_ME,
  shootDuringStall,
  stopWhen,
} from "ba-sim/strats";
import { EAST_LAUNCHER } from "ba-sim/tiles";

// the 2nd attacker claw specs the 42s ranger, and the 48s as it spawns from a tile east of the spawn (user)
const FIGHT = { kind: "ranger", home: tile(16, 45), specs: [42.0] } as const;
const LAST_SPAWN = 48.0;
const BESIDE_RANGER_SPAWN = tile(19, 45);
const TO_LAST_SPEC = 45.6;
// the latest the straight walk leaves to be out of the 54s spawn's sight on 54.0 (recording: 48.6)
const LEAVE_STRAIGHT_BY = 48.6;
// west of the healer spawn's sight (x >= 27 for y >= 30), then along the south
const AROUND_THE_SIGHT = [tile(26, 31), tile(36, 29)];
const FIFTY_FOUR = 7;
// south of the launcher, where the shooters stand
const AT_LAUNCHER = tile(40, 33);
// a healer following the player this far behind can't reach it to spray while it stops for a shot
const CLEAR_OF_FOLLOWER = 3;
// an rp healer poison won't kill by then is the healer player's to feed (the target end)
const RP_BY = waveTick(69.0);

/**
 * Wave 8 X. Takes arrows and runs up the west side, killing rangers and helping with fighters, out of the healers' sight
 * in the first call. Claw specs the 42s ranger, and the 48s as it spawns, then bows what's left (the dark bow on the last
 * one), goes straight to the cannon and shoots reds during the main's cape stall (user).
 */
export default teammateScript({
  id: "w8-x-2a",
  name: "W8 X 2a",
  role: "attacker",
  waves: [8],
  *run(a) {
    a.keepCalling();
    yield* fightWest(a, FIGHT, { done: () => a.time >= TO_LAST_SPEC - TICK / 2 });
    yield* specLastRanger(a);
    yield* toTheCannon(a);
    // fighters and rangers left in range hold the wave end, so they go before the reds
    yield* shootInRange(a);
    yield* a.send(a.clicks.openLauncher(EAST_LAUNCHER));
    yield* shootDuringStall(a, EAST_LAUNCHER);
    // whatever is left gets chased down, or the wave can't end
    yield* fightCombatNpcs(a, { loadout: () => bowNow(a), done: () => combatCleared(a) });
  },
});

// the 3rd age bow, or the dark bow on the last fighter or ranger (user)
function bowNow(a: PlayerApi): "bow" | "dark-bow" {
  return lastPenanceLeft(a) ? "dark-bow" : "bow";
}

// Waits a tile east of the ranger spawn with the claws on and the spec bar lit, and specs the 48s ranger as it spawns
// (user)
function* specLastRanger(a: PlayerApi): ScriptSteps {
  yield* a.send(a.clicks.walk(BESIDE_RANGER_SPAWN));
  yield* readyLoadout(a, "claws");
  yield* a.walkTo(BESIDE_RANGER_SPAWN);
  yield* a.send(a.clicks.toggleSpec());
  const last = () => livingSpawnedFrom(a, "ranger", LAST_SPAWN);
  yield* a.waitUntil(() => last() !== undefined || a.time > LAST_SPAWN + TICK, Infinity);
  const ranger = last();
  if (ranger !== undefined) {
    // the walk to the cannon goes on the next tick, as the spec swings (recording)
    const clicked = a.tick;
    yield* fightOne(a, ranger, { loadout: "claws", spec: true, done: () => a.tick > clicked });
  }
}

/**
 * Bows the fighters and rangers left (the dark bow on the last one), then walks straight to the launcher (recording). A
 * healer that follows the player is an rp to keep, so the player leaves the cleanup at once and brings it to the cannon,
 * shooting leftovers on the way when it can (user). One that leaves too late to be past the 54s spawn's sight on 54.0
 * goes around west of it, then along the south.
 */
function* toTheCannon(a: PlayerApi): ScriptSteps {
  const lured = () => followers(a).length > 0;
  yield* stopWhen(lured, fightCombatNpcs(a, { loadout: () => bowNow(a), done: () => combatCleared(a) }));
  const route = a.time > LEAVE_STRAIGHT_BY + TICK / 2 && a.game.healersOut < FIFTY_FOUR ? AROUND_THE_SIGHT : [];
  for (const at of [...route, AT_LAUNCHER]) {
    yield* walkShooting(a, at);
  }
}

function followers(a: PlayerApi) {
  return a.game.healers.filter((healer) => !healer.dying && follows(a, healer));
}

/**
 * Walks to the tile, stopping to shoot a fighter or ranger in range whenever the bow is ready and every healer following
 * the player is far enough behind not to spray it, which would lose the lure (user). Calls "rp me" once for an rp healer.
 */
function* walkShooting(a: PlayerApi, to: Tile): ScriptSteps {
  while (!sameTile(a.me.position, to)) {
    if (rpHealerOn(a, RP_BY) !== undefined && !called(a)) {
      a.chat(RP_ME);
    }
    const target = inRange(a);
    const clear = followers(a).every((healer) => chebyshev(healer.position, a.me.position) > CLEAR_OF_FOLLOWER);
    if (target !== undefined && clear && a.me.attackReadyOn <= a.tick + 1) {
      yield* attackOnce(a, target, { loadout: bowNow(a) });
    } else {
      const heading = a.me.destination !== null && sameTile(a.me.destination, to);
      yield* heading ? a.wait() : a.send(a.clicks.walk(to));
    }
  }
}

function* shootInRange(a: PlayerApi): ScriptSteps {
  for (let target = inRange(a); target !== undefined; target = inRange(a)) {
    yield* attackOnce(a, target, { loadout: bowNow(a) });
  }
}

function inRange(a: PlayerApi) {
  return a.game.combatNpcs.find((npc) => !npc.dying && chebyshev(npc.position, a.me.position) <= BOW_RANGE);
}

function called(a: PlayerApi): boolean {
  return a.chatMessages.some(({ from, text }) => from === a.me.slot && text.toLowerCase() === RP_ME);
}
