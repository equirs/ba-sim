import { attackerScript, tile, type AttackerApi, type ScriptSteps, type Tile } from "ba-sim";
import { attackOnce, BOW_RANGE, fightCombatNpcs, fightOne, fightWest, switchTo } from "ba-sim/utils/attacker";
import { chebyshev, sameTile, TICK, waveTick, letLand, stopWhen } from "ba-sim/utils/basics";
import { rpHealerOn, RP_ME } from "ba-sim/utils/calls";
import { shootDuringStall, EAST_SIDE_CANNON, shootLeftovers } from "ba-sim/utils/cannon";
import { combatCleared, lastPenanceLeft, livingSpawnedFrom } from "ba-sim/utils/penance";
import { follows } from "ba-sim/presets";
import { EAST_LAUNCHER } from "ba-sim/tiles";

// the 2nd attacker claw specs the 42s ranger, and the 48s as it spawns from a tile east of the spawn
const FIGHT = { kind: "ranger", home: tile(16, 45), specs: [42.0] } as const;
const LAST_SPAWN = 48.0;
const BESIDE_RANGER_SPAWN = tile(19, 45);
const TO_LAST_SPEC = 45.6;
// On the way to the cannon, where the 54s spawn can't see the player. The cleanup starts there, since a stop for a shot
// before it leaves the player in the 54s's sight when it picks a target.
const SAFE_FROM_SPAWN = tile(37, 30);
// south of the launcher, where the shooters stand
const AT_LAUNCHER = tile(40, 33);
// a healer following the player this far behind can't reach it to spray while it stops for a shot
const CLEAR_OF_FOLLOWER = 3;
// an rp healer poison won't kill by then is the healer player's to feed (the target end)
const RP_BY = waveTick(69.0);

/**
 * Wave 8 X. Takes arrows and runs up the west side, killing rangers and helping with fighters, out of the healers'
 * sight in the first call. Claw specs the 42s ranger, and the 48s as it spawns. Then goes straight to the cannon, bows
 * what's left in range (the dark bow on the last one) and shoots reds during the main's cape stall.
 */
export default attackerScript({
  id: "w8-x-2a",
  name: "X 2a",
  role: "attacker",
  waves: [8],
  formats: ["DuoAtt"],
  *run(a) {
    a.keepCalling();
    yield* fightWest(a, FIGHT, { done: () => a.time >= TO_LAST_SPEC - TICK / 2 });
    yield* specLastRanger(a);
    // straight on the tick after the spec, to be in the cannon's blind spot when the 54s spawns
    yield* walkShooting(a, SAFE_FROM_SPAWN, { shoot: false });
    // fighters and rangers left in range hold the wave end, so they go before the reds
    yield* shootInRange(a);
    yield* walkShooting(a, AT_LAUNCHER, { shoot: true });
    yield* shootInRange(a);
    yield* a.send(a.clicks.openLauncher(EAST_LAUNCHER));
    yield* a.waitUntil(() => a.me.launcherOpen || a.me.idle);
    // fighters and rangers that come in range go before the reds too
    while (yield* stopWhen(() => inRange(a) !== undefined, shootDuringStall(a, EAST_LAUNCHER))) {
      yield* letLand(a);
      yield* shootInRange(a);
    }
    // whatever is left gets chased down, or the wave can't end
    yield* fightCombatNpcs(a, { loadout: () => bowNow(a), done: () => combatCleared(a) });
    yield* shootLeftovers(a, EAST_SIDE_CANNON);
  },
});

// the 3rd age bow, or the dark bow on the last fighter or ranger
function bowNow(a: AttackerApi): "bow" | "dark-bow" {
  return lastPenanceLeft(a) ? "dark-bow" : "bow";
}

// Waits a tile east of the ranger spawn with the claws on and the spec bar lit, and specs the 48s ranger as it spawns
function* specLastRanger(a: AttackerApi): ScriptSteps {
  yield* a.send(a.clicks.walk(BESIDE_RANGER_SPAWN), ...switchTo(a, "claws"), a.clicks.toggleSpec());
  yield* a.waitUntilOn(BESIDE_RANGER_SPAWN);
  const last = () => livingSpawnedFrom(a, "ranger", LAST_SPAWN);
  yield* a.waitUntil(() => last() !== undefined || a.time > LAST_SPAWN + TICK, Infinity);
  const ranger = last();
  if (ranger !== undefined) {
    // the walk to the cannon goes on the next tick, as the spec swings
    const clicked = a.tick;
    yield* fightOne(a, ranger, { loadout: "claws", spec: true, done: () => a.tick > clicked });
  }
}

function followers(a: AttackerApi) {
  return a.game.healers.filter((healer) => !healer.dying && follows(a, healer));
}

/**
 * Walks to the tile with the bow for what's left wielded. With shots on, stops to shoot a fighter or ranger in range,
 * unless a healer following the player is close enough to spray it, which would lose the lure. Calls "rp me" once for
 * an rp healer.
 */
function* walkShooting(a: AttackerApi, to: Tile, { shoot }: { shoot: boolean }): ScriptSteps {
  while (!sameTile(a.me.position, to)) {
    if (rpHealerOn(a, RP_BY) !== undefined && !called(a)) {
      a.chat(RP_ME);
    }
    const target = inRange(a);
    const clear = followers(a).every((healer) => chebyshev(healer.position, a.me.position) > CLEAR_OF_FOLLOWER);
    if (shoot && target !== undefined && clear && a.me.attackReadyOn <= a.tick + 1) {
      yield* attackOnce(a, target, { loadout: bowNow(a) });
      continue;
    }
    // a wield keeps the path
    const gear = switchTo(a, bowNow(a));
    const heading = a.me.destination !== null && sameTile(a.me.destination, to);
    yield* heading ? a.send(...gear) : a.send(...gear, a.clicks.walk(to));
  }
}

function* shootInRange(a: AttackerApi): ScriptSteps {
  for (let target = inRange(a); target !== undefined; target = inRange(a)) {
    yield* attackOnce(a, target, { loadout: bowNow(a) });
  }
}

function inRange(a: AttackerApi) {
  return a.game.combatNpcs.find((npc) => !npc.dying && chebyshev(npc.position, a.me.position) <= BOW_RANGE);
}

function called(a: AttackerApi): boolean {
  return a.chatMessages.some(({ from, text }) => from === a.me.slot && text.toLowerCase() === RP_ME);
}
