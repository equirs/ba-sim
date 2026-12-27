import { attackerScript, tile, type AttackerApi, type ScriptSteps, type Tile } from "ba-sim";
import { attackOnce, fightCombatNpcs, fightOne, fightWest, switchTo } from "ba-sim/utils/attacker";
import { chebyshev, sameTile, TICK, waveTick, letLand, stopWhen } from "ba-sim/utils/basics";
import { rpHealerOn, RP_ME } from "ba-sim/utils/calls";
import { shootDuringStall, EAST_SIDE_CANNON, shootLeftovers } from "ba-sim/utils/cannon";
import { WEAPON_RANGES } from "ba-sim/mechanics";
import { combatCleared, lastCombatNpcLeft, livingSpawnedFrom } from "ba-sim/utils/penance";
import { follows } from "ba-sim/presets";
import { BY_THE_RANGER_SPAWN, EAST_CANNON, EAST_LAUNCHER } from "ba-sim/tiles";

const FIGHT = { kind: "ranger", home: tile(16, 45), specs: [42.0] } as const;
const TO_LAST_SPEC = 45.6;
// 54s can't see you here. Don't start shooting until you reach this, stopping earlier leaves you in its los when it
// picks a target.
const SAFE_FROM_SPAWN = tile(37, 30);

/**
 * Grab arrows, run up west side, rangers first. Claw spec the 42s ranger, and the 48s as it spawns.
 * Straight to the cannon, bow anything in range (dark bow the last one), shoot reds during main's cape.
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
    // leave right after the spec to be in the cannon's blind spot when the 54s spawns
    yield* walkShooting(a, SAFE_FROM_SPAWN, { shoot: false });
    // anything in range holds up the wave, so kill it before shooting reds
    yield* shootInRange(a);
    yield* walkShooting(a, EAST_CANNON, { shoot: true });
    yield* shootInRange(a);
    yield* a.send(a.clicks.openLauncher(EAST_LAUNCHER));
    yield* a.waitUntil(() => a.me.launcherOpen || a.me.idle);
    while (yield* stopWhen(() => inRange(a) !== undefined, shootDuringStall(a, EAST_LAUNCHER))) {
      yield* letLand(a);
      yield* shootInRange(a);
    }
    yield* fightCombatNpcs(a, { loadout: () => bowNow(a), done: () => combatCleared(a) });
    yield* shootLeftovers(a, EAST_SIDE_CANNON);
  },
});

const LAST_SPAWN = 48.0;

// wait 1e of the ranger spawn with claws and spec on, spec the 48s ranger as it spawns
function* specLastRanger(a: AttackerApi): ScriptSteps {
  yield* a.send(a.clicks.walk(BY_THE_RANGER_SPAWN), ...switchTo(a, "claws"), a.clicks.toggleSpec());
  yield* a.waitUntilOn(BY_THE_RANGER_SPAWN);
  const last = () => livingSpawnedFrom(a, "ranger", LAST_SPAWN);
  yield* a.waitUntil(() => last() !== undefined || a.time > LAST_SPAWN + TICK, Infinity);
  const ranger = last();
  if (ranger !== undefined) {
    // start walking to the cannon the tick after, as the spec goes off
    const clicked = a.tick;
    yield* fightOne(a, ranger, { loadout: "claws", spec: true, done: () => a.tick > clicked });
  }
}

// a healer this far behind can't reach you if you stop to shoot
const CLEAR_OF_FOLLOWER = 3;
// if poison won't kill an rp by this (target end), healer has to feed it
const RP_BY = waveTick(69.0);

/**
 * Walk to the tile with the right bow equipped. If shooting, stop for anything in range, unless a healer behind you
 * would spray you and lose the lure. Call "rp me" once if an rp is on you.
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
    // switching doesn't stop your path
    const gear = switchTo(a, bowNow(a));
    const heading = a.me.destination !== null && sameTile(a.me.destination, to);
    yield* heading ? a.send(...gear) : a.send(...gear, a.clicks.walk(to));
  }
}

function called(a: AttackerApi): boolean {
  return a.chatMessages.some(({ from, text }) => from === a.me.slot && text.toLowerCase() === RP_ME);
}

function inRange(a: AttackerApi) {
  return a.game.combatNpcs.find(
    (npc) => !npc.dying && chebyshev(npc.position, a.me.position) <= WEAPON_RANGES["3rd-age-bow"],
  );
}

function followers(a: AttackerApi) {
  return a.game.healers.filter((healer) => !healer.dying && follows(a, healer));
}

// 3rd age bow, dark bow for the last one
function bowNow(a: AttackerApi): "bow" | "dark-bow" {
  return lastCombatNpcLeft(a) ? "dark-bow" : "bow";
}

function* shootInRange(a: AttackerApi): ScriptSteps {
  for (let target = inRange(a); target !== undefined; target = inRange(a)) {
    yield* attackOnce(a, target, { loadout: bowNow(a) });
  }
}
