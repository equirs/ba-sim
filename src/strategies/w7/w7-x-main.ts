import {
  attackerScript,
  tile,
  type CombatNpcView,
  type HealerView,
  type AttackerApi,
  type ScriptSteps,
  type Tile,
} from "ba-sim";
import { attackOnce, fightWestThenDarkBow, type WestFight } from "ba-sim/utils/attacker";
import { chebyshev, sameTile, TICK, waveTick, eachTick, stopWhen } from "ba-sim/utils/basics";
import { chatCalls, holdRpLures, lastChat } from "ba-sim/utils/calls";
import { penanceStep } from "ba-sim/utils/movement";
import {
  combatCleared,
  livingSpawnedFrom,
  luredOntoRole,
  ownHitsKill,
  spawnedFrom,
  likelyTarget,
  luredTo,
} from "ba-sim/utils/penance";
import {
  capeToEnd,
  guaranteedInterface,
  holdWaveEndCheck,
  outlastsStall,
  type StallGuess,
} from "ba-sim/utils/wave-end";
import { callXSevenWestRp, capeClickFor, xSevenCapeAt, xSevenCautiousCall, xSevenEnd } from "ba-sim/presets";
import { EAST_LAUNCHER } from "ba-sim/tiles";
import { WEAPON_RANGES, SPAWN_INTERVAL_TICKS, SPAWN_INTERVAL_SECONDS, STALL_TICKS } from "ba-sim/mechanics";

const SPECCED_SPAWNS = [30.0, 36.0];
const FIGHT: WestFight = {
  kind: "fighter",
  home: tile(16, 44),
  specs: SPECCED_SPAWNS,
  // last fighter, hit it from x=26
  lastSpawn: 42.0,
  darkBowTile: tile(26, 38),
  leaveForDarkBow: 37.2,
  latestLeave: 39.0,
  // bow tag brings the 30s fighter closer for the spec
  tagFresh: (npc) =>
    npc.kind === "fighter" && spawnedFrom(npc, SPECCED_SPAWNS[0]!) && !spawnedFrom(npc, SPECCED_SPAWNS[1]!),
};

/**
 * Grab arrows, run up west side, kill fighters. Claw spec 30s and 36s fighters, dark bow the 42s.
 * Strength cape beside the healer for a 66.0 end, or a longer one if the wave is late. Force the wave end.
 */
export default attackerScript({
  id: "w7-x-main",
  name: "X main",
  role: "attacker",
  waves: [7],
  formats: ["DuoAtt"],
  *run(m) {
    m.keepCalling();
    // keep the 24s lured if it follows you, so it can come back to the cannon for its rp
    const fight = holdRpLures(m, fightWestThenDarkBow(m, FIGHT), (at) => m.game.healerSpawnCanSee(at));
    yield* eachTick(callXSevenWestRp(m), fight);
    const watch = roamingOnHealer(m);
    const caution = cautionCall(m, () => watch.roaming() || watch.walked());
    const update = () => {
      watch.update();
      caution.update();
    };
    yield* eachTick(
      update,
      darkBowFighterAgain(m, () => capePlan(m, watch.roaming).cape),
    );
    yield* eachTick(update, cape(m, watch.roaming, caution.cautious));
    yield* holdWaveEndCheck(m);
  },
});

interface Watched {
  onHealer: boolean;
  moves: number;
  last: Tile;
}

interface HealerWatch {
  readonly update: () => void;
  /** Whether one bounced off west, means a longer cape. */
  readonly roaming: () => boolean;
  /** Whether one kept walking around after spawning, only makes 3x wait for 56.4. */
  readonly walked: () => boolean;
}

// 48s or 54s goes for the healer in its first ticks, then keeps walking for most of the ticks after
const SPRAY_TICKS = 3;
const ROAM_TICKS = 8;
const ROAM_MOVES = 4;
const FORTY_EIGHT = 48.0;

/**
 * Watch if the 48s or 54s goes for the healer, then bounces off west or keeps walking around. If it stays near the
 * pinning tiles, it still usually dies on time.
 */
function roamingOnHealer(m: AttackerApi): HealerWatch {
  const watched = new Map<number, Watched>();
  let bounced = false;
  let walked = false;
  const update = () => {
    for (const healer of m.game.healers) {
      const age = m.game.tick - healer.spawnedOn;
      if (healer.spawnedOn < waveTick(FORTY_EIGHT) || age < 1 || age > ROAM_TICKS) {
        continue;
      }
      const entry = watched.get(healer.id) ?? { onHealer: false, moves: 0, last: healer.position };
      entry.onHealer ||= age <= SPRAY_TICKS && onHealerPlayer(m, healer);
      entry.moves += sameTile(entry.last, healer.position) ? 0 : 1;
      entry.last = healer.position;
      watched.set(healer.id, entry);
      walked ||= entry.onHealer && entry.moves >= ROAM_MOVES;
    }
    bounced ||= bouncedWest(m, watched);
  };
  return { update, roaming: () => bounced, walked: () => walked };
}

function onHealerPlayer(m: AttackerApi, healer: HealerView): boolean {
  return luredOntoRole(m, healer, "healer");
}

const BOUNCED_WEST_X = 42;

/**
 * Whether a 48s or 54s went for the healer and bounced off west of (45,41). If it relures onto a runner there, healer
 * pins it and it still dies on time.
 */
function bouncedWest(m: AttackerApi, watched: ReadonlyMap<number, Watched>): boolean {
  return m.game.healers.some(
    (healer) =>
      watched.get(healer.id)?.onHealer === true &&
      !healer.dying &&
      !onHealerPlayer(m, healer) &&
      healer.position.x <= BOUNCED_WEST_X,
  );
}

/**
 * From 48.0 until you cape, look for reasons to play it safe. Type "66" as soon as you know so the team shoots at 56.4
 * instead.
 */
function cautionCall(m: AttackerApi, roaming: () => boolean): { update: () => void; cautious: () => boolean } {
  let called = false;
  const update = () => {
    const deciding = m.time >= FORTY_EIGHT - TICK / 2 && m.time < xSevenCapeAt(m) - TICK / 2;
    if (!called && deciding && cautious(m, roaming)) {
      called = true;
      // public chat, teammates can still see it overhead with the launcher open
      m.chat(xSevenCautiousCall(), "public");
    }
  };
  return { update, cautious: () => called };
}

const FIFTH = 5;
// how many of the 42s's 3 foods must land to not wait for the 54s. 2 worked better than 3
const FED_FORTY_TWO = 2;
// healer is done feeding the 42s by now, steps end at 47.4
const FORTY_TWO_FOODS_KNOWN = 50.4;
const ON_TIME_TWO_X = 66.0;

/**
 * Whether 3x already looks like it'll miss 63.6 at the 54.0 click, so wait to see the 54s's target like 2x does. True
 * if the 48s is unsettled on the healer, or the 42s has 1 food or less by 50.4.
 * If healer called a late end, you're already using a longer cape at 54.0.
 */
function cautious(m: AttackerApi, roaming: () => boolean): boolean {
  if (xSevenEnd(m) >= ON_TIME_TWO_X || calledEnd(m) > xSevenEnd(m)) {
    return false;
  }
  const fortyTwo = m.game.healer(FIFTH);
  const unfed =
    m.time >= FORTY_TWO_FOODS_KNOWN - TICK / 2 &&
    fortyTwo !== undefined &&
    fortyTwo.spawnedOn < waveTick(FORTY_EIGHT) &&
    !fortyTwo.dying &&
    fortyTwo.foodsEaten < FED_FORTY_TWO;
  return roaming() || unfed;
}

// latest end the healer called, e.g. 69 for "69+", otherwise 0
function calledEnd(m: AttackerApi): number {
  const ends = chatCalls(m, /\+$/, { role: "healer" }).map(({ text }) => Number(text.slice(0, -1)));
  return Math.max(0, ...ends);
}

type Cape = "strength-cape" | "woodcutting-cape" | "cooking-cape";

// beside the healer's spot, come from the southwest so you don't phase them
const BY_THE_HEALER = tile(46, 41);

/**
 * Walk beside the healer. If the 42s fighter lived, dark bow it again if it comes in range, up to a tick before you
 * cape. Don't wait for it, the 48s would lure on you. Equip the cape while waiting so a late shot doesn't delay the
 * emote.
 */
function* darkBowFighterAgain(m: AttackerApi, cape: () => Cape): ScriptSteps {
  const capeClick = xSevenCapeAt(m);
  const before = () => m.time < capeClick - TICK / 2;
  yield* m.startWalking(BY_THE_HEALER);
  while (before()) {
    const fighter = livingSpawnedFrom(m, "fighter", FIGHT.lastSpawn);
    // it may only be out of view, it follows you east
    const dead = fighter === undefined ? combatCleared(m) : ownHitsKill(m, fighter);
    if (dead) {
      break;
    }
    const from = m.me.position;
    if (fighter !== undefined && canShoot(m, fighter)) {
      // walking toward the fighter can't make the cape late
      const off = () => !before() || !sameTile(m.me.position, from);
      yield* stopWhen(off, attackOnce(m, fighter, { loadout: "dark-bow" }));
      // you keep attacking until it's dead, so click back to avoid being pulled along
      if (before()) {
        yield* m.startWalking(BY_THE_HEALER);
      }
    } else if (!m.me.wears(cape()) && m.me.inventory.includes(cape())) {
      yield* m.send(...m.clicks.wield(cape()));
    } else {
      yield* m.wait();
    }
  }
  if (!sameTile(m.me.position, BY_THE_HEALER)) {
    yield* m.walkTo(BY_THE_HEALER);
  }
}

// Whether you can shoot without being pulled off your tile: bow is ready, you're standing still, and the fighter stays
// in range after its next step.
function canShoot(m: AttackerApi, fighter: CombatNpcView): boolean {
  if (m.me.destination !== null || m.me.attackReadyOn > m.tick + 1) {
    return false;
  }
  // you wait by the healer either way, so only hold a shot on the way there
  if (!sameTile(m.me.position, BY_THE_HEALER) && nearSpawnInSight(m)) {
    return false;
  }
  const from = m.me.position;
  const target = luredTo(m, fighter);
  const next = target === null ? fighter.position : penanceStep(m, fighter.position, target);
  const sees = (at: Tile) => m.game.lineOfSight(from, at);
  return sees(fighter.position) && sees(next) && chebyshev(next, from) <= WEAPON_RANGES["dark-bow"];
}

// fresh healers pick a target within this many ticks
const SPAWN_TARGET_TICKS = 2;

// whether shooting would leave you in healer spawn los during a spawn, which lures it on you
function nearSpawnInSight(m: AttackerApi): boolean {
  if (!m.game.healerSpawnCanSee(m.me.position)) {
    return false;
  }
  const next = m.game.nextSpawnCheckTick;
  const spawning = m.game.healersOut < m.game.healersTotal;
  return (
    (spawning && next - m.tick <= SPAWN_TARGET_TICKS) || m.tick - (next - SPAWN_INTERVAL_TICKS) <= SPAWN_TARGET_TICKS
  );
}

interface CapePlan {
  readonly cape: Cape;
  readonly click: number;
  readonly forced: boolean;
}

// last click that still holds the 60.6 call change
const LATEST_CAPE = 60.0;
// 69.0 did better than 72.0 and 75.0 in 2x
const ROAMING_LATE = 3.0;
// longest first, a longer stall dupes more reds
const CAPES: readonly Cape[] = ["cooking-cape", "woodcutting-cape", "strength-cape"];

/**
 * Pick the longest cape that doesn't go past the expected end, click it so its check lands on that end. The click is
 * between strength's usual time and 60.0, e.g. for 2x: strength at 56.4 (66.0), woodcutting (69.0), cooking (72.0),
 * cooking at 59.4 (75.0).
 * If a healer hasn't spawned yet, wait for its check so the stall doesn't delay it. Cape on the spawn if it's called,
 * e.g. "60sp".
 * Add the guaranteed interface if the wave looks longer than the stall, a spawn is late, or fighters/rangers are alive.
 * It costs a tick, since it can't come before 3x's 54.0 click.
 * Healer's calls cover the healers they feed, judge the rest by poison and reds.
 */
function capePlan(m: AttackerApi, roaming: () => boolean, onTime = xSevenEnd(m)): CapePlan {
  const cleaningUp = m.game.combatNpcs.some((npc) => !npc.dying && !ownHitsKill(m, npc));
  const end = Math.max(expectedEnd(m, onTime), roaming() ? onTime + ROAMING_LATE : 0);
  const spawn = calledSpawn(m) ?? (m.game.healersOut < m.game.healersTotal ? nextSpawnCheck(m) : null);
  const capeAt = capeClickFor(onTime);
  const earliest = Math.max(spawn ?? 0, capeAt);
  const held = CAPES.filter((cape) => m.me.canStall(cape));
  const clickFor = (cape: Cape) => end - TICK * (STALL_TICKS[cape] + 1);
  const cape = held.find((each) => clickFor(each) >= earliest - TICK / 2) ?? held.at(-1)!;
  const click = Math.min(Math.max(clickFor(cape), earliest), Math.max(LATEST_CAPE, earliest));
  const lateSpawn = spawn !== null && spawn > capeAt + TICK / 2;
  const late = end > onTime + TICK / 2 || outlastsStall(m, STALL_TICKS[cape], redsKill(m));
  return { cape, click, forced: cleaningUp || lateSpawn || late };
}

// 54s on the healer usually means the wave runs 3.0 late
const LURED_FIFTY_FOUR_LATE = 3.0;
// no 42 and the 48s isn't on def: it won't get reds, so cape cooking at 60.0
const UNLURED_FORTY_EIGHT_LATE = 9.6;

/** When you expect the wave to end, from healer's late call and whether the 54s is on them. */
function expectedEnd(m: AttackerApi, onTime: number): number {
  const lured = fiftyFourOnHealer(m) ? onTime + LURED_FIFTY_FOUR_LATE : 0;
  return Math.max(onTime, calledEnd(m), lured, unluredFortyEight(m) ? onTime + UNLURED_FORTY_EIGHT_LATE : 0);
}

const FIFTY_FOUR = 54.0;

function fiftyFourOnHealer(m: AttackerApi): boolean {
  return m.game.healers.some(
    (healer) => !healer.dying && healer.spawnedOn >= waveTick(FIFTY_FOUR) && luredOntoRole(m, healer, "healer"),
  );
}

function unluredFortyEight(m: AttackerApi): boolean {
  const fifth = m.game.healer(FIFTH);
  if (fifth === undefined || fifth.spawnedOn < waveTick(FORTY_EIGHT) || likelyTarget(m, fifth) === null) {
    return false;
  }
  return !luredOntoRole(m, fifth, "defender");
}

// last spawn from healer's latest call (e.g. "60sp"). cape on it so the stall doesn't delay it
function calledSpawn(m: AttackerApi): number | null {
  const spawn = lastChat(m, /sp$/, { role: "healer" });
  return spawn === undefined ? null : Math.max(LATEST_CAPE, Number(spawn.text.slice(0, -2)));
}

// next check that can spawn a healer
function nextSpawnCheck(m: AttackerApi): number {
  return Math.ceil((m.time + TICK / 2) / SPAWN_INTERVAL_SECONDS) * SPAWN_INTERVAL_SECONDS;
}

// Healers from before the 48s, killed by poison and reds during the stall. Runners almost always die by 62.4 to def's
// multi, which you can't see coming.
// Counting fewer than 3 shooters makes up for bad guesses, 2 for 3x and 3 for 2x worked best.
function redsKill(m: AttackerApi): StallGuess {
  return {
    reds: { launcher: EAST_LAUNCHER, shooters: xSevenEnd(m) < ON_TIME_TWO_X ? 2 : 3 },
    counts: ({ spawnedOn }) => spawnedOn < waveTick(FORTY_EIGHT),
    runnersDieWithin: () => true,
  };
}

/** Cape by the plan, rechecking every tick until a tick before the click. Equip it a tick before emoting. */
function* cape(m: AttackerApi, roaming: () => boolean, cautious: () => boolean): ScriptSteps {
  yield* m.waitUntilTime(xSevenCapeAt(m) - TICK);
  const onTime = cautious() ? ON_TIME_TWO_X : xSevenEnd(m);
  let locked: CapePlan | null = null;
  for (;;) {
    const plan: CapePlan = locked ?? capePlan(m, roaming, onTime);
    if (plan.click <= m.time + TICK + TICK / 2) {
      locked = plan;
    }
    if (m.me.inventory.includes(plan.cape)) {
      const tell = m.toTell === null ? [] : [m.clicks.tell(m.toTell)];
      yield* m.send(...tell, ...m.clicks.wield(plan.cape));
      continue;
    }
    if (m.time >= plan.click - TICK / 2) {
      // check again on the emote tick, e.g. a fighter might be dead by now
      const forced = capePlan(m, roaming, onTime).forced;
      m.note(`${plan.cape} at ${m.time.toFixed(1)}${forced ? " with the guaranteed interface" : ""}`);
      yield* capeToEnd(m, ...(forced ? guaranteedInterface(m) : []));
      break;
    }
    yield* m.wait();
  }
}
