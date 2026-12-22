import {
  chebyshev,
  sameTile,
  teammateScript,
  TICK,
  tile,
  waveTick,
  type CombatNpcView,
  type HealerView,
  type PlayerApi,
  type Role,
  type ScriptSteps,
  type Tile,
} from "ba-sim";
import {
  attackOnce,
  capeClickFor,
  capeToEnd,
  chatCalls,
  eachTick,
  fightWestThenDarkBow,
  guaranteedInterface,
  holdWaveEndCheck,
  lastChat,
  livingSpawnedFrom,
  luredOntoRole,
  outlastsStall,
  ownHitsKill,
  penanceStep,
  spawnedFrom,
  type StallGuess,
  stopWhen,
  type WestFight,
  xSevenCapeAt,
  xSevenCautiousCall,
  xSevenEnd,
} from "ba-sim/strats";
import { EAST_LAUNCHER } from "ba-sim/tiles";

// the fighters the main claw specs spawn then
const SPECCED_SPAWNS = [30.0, 36.0];
const FIGHT: WestFight = {
  kind: "fighter",
  home: tile(16, 44),
  specs: SPECCED_SPAWNS,
  // the last fighter, hit from x=26 (user)
  lastSpawn: 42.0,
  darkBowTile: tile(26, 38),
  leaveForDarkBow: 37.2,
  latestLeave: 39.0,
  // a bow shot brings the 30s fighter closer before its spec
  tagFresh: (npc) =>
    npc.kind === "fighter" && spawnedFrom(npc, SPECCED_SPAWNS[0]!) && !spawnedFrom(npc, SPECCED_SPAWNS[1]!),
};
const DARK_BOW_RANGE = 10;
// a fresh healer picks its target within this many ticks of the spawn
const SPAWN_TARGET_TICKS = 2;
// beside the healer player's spot, reached from the south-west so the main doesn't phase them (user)
const BY_THE_HEALER = tile(46, 41);
// the last click that still holds the 60.6 call change (user)
const LATEST_CAPE = 60.0;
// a 54s lured onto the healer player usually means the wave runs 3.0 past on time (user)
const LURED_FIFTY_FOUR_LATE = 3.0;
const FIFTY_FOUR = 54.0;
// with no 42 spawn, a 48s that doesn't lure onto the defender gets no reds, so the main capes cooking on 60.0 (user)
const UNLURED_FORTY_EIGHT_LATE = 9.6;
const FIFTH = 5;
// 2 of the 3x code's 3 foods on the 42s did better than 3 as the cue to wait for the 54s (200 seeds, mean 70.46 vs 70.75)
const FED_FORTY_TWO = 2;
// the healer player's 42s steps end on 47.4, and its foods by 50.4 were its foods at 53.4 on all but 1 of 200 seeds
const FORTY_TWO_FOODS_KNOWN = 50.4;
// a 48s or 54s that targets the healer player in its first ticks and walks on most of the ticks after (user)
const SPRAY_TICKS = 3;
const ROAM_TICKS = 8;
const ROAM_MOVES = 4;
const BOUNCED_WEST_X = 42;
// 69.0 beat 72.0 and 75.0 by 72.0 in the 2x code, and lost little after (200 seeds)
const ROAMING_LATE = 3.0;
const FORTY_EIGHT = 48.0;
const ON_TIME_TWO_X = 66.0;
// The healers spawned before the 48s, which poison and the team's reds kill during the stall. The runners die to the
// defender's multikill, by 62.4 on all but 5 of 200 seeds, which the main can't see coming.
// Counting fewer of the 3 shooters makes up for the guess's misses: 2 in the 3x code and 3 in the 2x code did best (200
// seeds).
function redsKill(m: PlayerApi): StallGuess {
  return {
    reds: { launcher: EAST_LAUNCHER, shooters: xSevenEnd(m) < ON_TIME_TWO_X ? 2 : 3 },
    counts: ({ spawnedOn }) => spawnedOn < waveTick(FORTY_EIGHT),
    runnersDieWithin: () => true,
  };
}

type Cape = "strength-cape" | "woodcutting-cape" | "cooking-cape";
// the capes' stalls in ticks, longest first, since a longer stall dupes more reds and holds the call longer
const CAPES: readonly [Cape, number][] = [
  ["cooking-cape", 25],
  ["woodcutting-cape", 20],
  ["strength-cape", 15],
];
// spawn checks come every 6 seconds
const SPAWN_CHECKS = 6.0;

// the next spawn check at or after now that a healer still to spawn can come out on
function nextSpawnCheck(m: PlayerApi): number {
  return Math.ceil((m.time + TICK / 2) / SPAWN_CHECKS) * SPAWN_CHECKS;
}

// the latest end the healer player called, e.g. 69 for "69+", or 0
function calledEnd(m: PlayerApi): number {
  const ends = chatCalls(m, /\+$/, { role: "healer" }).map(({ text }) => Number(text.slice(0, -1)));
  return Math.max(0, ...ends);
}

// the last spawn by the healer player's latest call (e.g. "60sp"), on which the main capes, so the stall doesn't hold it
// back
function calledSpawn(m: PlayerApi): number | null {
  const spawn = lastChat(m, /sp$/, { role: "healer" });
  return spawn === undefined ? null : Math.max(LATEST_CAPE, Number(spawn.text.slice(0, -2)));
}

function unluredFortyEight(m: PlayerApi): boolean {
  const fifth = m.game.healer(FIFTH);
  if (fifth === undefined || fifth.spawnedOn < waveTick(FORTY_EIGHT) || fifth.target === null) {
    return false;
  }
  return !luredOntoRole(m, fifth, "defender");
}

interface Watched {
  onHealer: boolean;
  moves: number;
  last: Tile;
}

function onHealerPlayer(m: PlayerApi, healer: HealerView): boolean {
  return luredOntoRole(m, healer, "healer");
}

interface HealerWatch {
  readonly update: () => void;
  /** Whether one bounced off west, so the main capes longer. */
  readonly roaming: () => boolean;
  /** Whether one kept walking about in its first ticks, which only makes the 3x code's main wait for 56.4. */
  readonly walked: () => boolean;
}

/**
 * Watches the 48s and 54s spawns for one that goes for the healer player, then bounces off west or keeps walking about.
 * One that keeps walking near the pinning tiles still dies on time more often than not (user, 200 seeds).
 */
function roamingOnHealer(m: PlayerApi): HealerWatch {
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

/**
 * Returns whether a 48s or 54s that went for the healer player bounced off west of their (45,41) area. One that relures
 * onto a runner there gets pinned by the healer player south of it and still dies on time (user).
 */
function bouncedWest(m: PlayerApi, watched: ReadonlyMap<number, Watched>): boolean {
  return m.game.healers.some(
    (healer) =>
      watched.get(healer.id)?.onHealer === true &&
      !healer.dying &&
      !onHealerPlayer(m, healer) &&
      healer.position.x <= BOUNCED_WEST_X,
  );
}

function fiftyFourOnHealer(m: PlayerApi): boolean {
  const player = m.game.players("healer")[0]?.position;
  return m.game.healers.some(
    ({ spawnedOn, dying, target }) =>
      !dying &&
      spawnedOn >= waveTick(FIFTY_FOUR) &&
      target?.kind === "player" &&
      player !== undefined &&
      target.position.x === player.x &&
      target.position.y === player.y,
  );
}

/** Returns the end the main expects from what it sees: the healer player's late call, and a 54s lured onto them. */
function expectedEnd(m: PlayerApi, onTime: number): number {
  const lured = fiftyFourOnHealer(m) ? onTime + LURED_FIFTY_FOUR_LATE : 0;
  return Math.max(onTime, calledEnd(m), lured, unluredFortyEight(m) ? onTime + UNLURED_FORTY_EIGHT_LATE : 0);
}

interface CapePlan {
  readonly cape: Cape;
  readonly click: number;
  readonly forced: boolean;
}

/**
 * Picks the longest cape whose stall doesn't pass the expected end, clicked so the check it holds comes on that end,
 * from the strength cape's on-time click up to 60.0, the last click that extends the call (user). E.g. in the 2x code,
 * strength at 56.4 for 66.0, woodcutting for 69.0, cooking for 72.0 and cooking at 59.4 for 75.0. While a healer is still
 * to spawn, a stall over its check would hold it back, so the click waits for the check, and a called last spawn (e.g.
 * "60sp") gets it on the spawn. A wave that looks to outlast the stall, a late spawn, or fighters or rangers still alive
 * put up the guaranteed interface too, which can't come a tick before the 3x code's 54.0 click, so it costs a tick
 * (user). The healer player's calls tell the end of the healers they feed, and the main judges the rest by their poison
 * and the team's reds.
 */
function capePlan(m: PlayerApi, roaming: () => boolean, onTime = xSevenEnd(m)): CapePlan {
  const cleaningUp = m.game.combatNpcs.some((npc) => !npc.dying && !ownHitsKill(m, npc));
  const end = Math.max(expectedEnd(m, onTime), roaming() ? onTime + ROAMING_LATE : 0);
  const spawn = calledSpawn(m) ?? (m.game.healersOut < m.game.healersTotal ? nextSpawnCheck(m) : null);
  const capeAt = capeClickFor(onTime);
  const earliest = Math.max(spawn ?? 0, capeAt);
  const held = CAPES.filter(([cape]) => m.me.canStall(cape));
  const clickFor = ([, ticks]: [Cape, number]) => end - TICK * (ticks + 1);
  const [cape, ticks] = held.find((each) => clickFor(each) >= earliest - TICK / 2) ?? held.at(-1)!;
  const click = Math.min(Math.max(clickFor([cape, ticks]), earliest), Math.max(LATEST_CAPE, earliest));
  const lateSpawn = spawn !== null && spawn > capeAt + TICK / 2;
  const late = end > onTime + TICK / 2 || outlastsStall(m, ticks, redsKill(m));
  return { cape, click, forced: cleaningUp || lateSpawn || late };
}

/**
 * Returns whether the 3x code's wave already looks to miss 63.6 at the 54.0 click, so the main waits for the 54s's target
 * as in the 2x code (user): a 48s walking about on or bouncing off the healer player, or a 42s with 1 food or fewer by
 * 50.4, which never ended on 63.6 (200 seeds). A late call from the healer player already picks a longer cape at 54.0.
 */
function cautious(m: PlayerApi, roaming: () => boolean): boolean {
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

/**
 * Watches for a cautious cape from 48.0 until the cape's click, and types "66" as soon as the main knows, so the team
 * knows to shoot on 56.4 instead (user).
 */
function cautionCall(m: PlayerApi, roaming: () => boolean): { update: () => void; cautious: () => boolean } {
  let called = false;
  const update = () => {
    const deciding = m.time >= FORTY_EIGHT - TICK / 2 && m.time < xSevenCapeAt(m) - TICK / 2;
    if (!called && deciding && cautious(m, roaming)) {
      called = true;
      // public chat shows over the main's head, which teammates with the cannon's interface open still see (user)
      m.chat(xSevenCautiousCall(), "public");
    }
  };
  return { update, cautious: () => called };
}

/**
 * Capes by the plan, which it reads again each tick until the click is a tick off, wearing the cape a tick ahead of the
 * emote (user).
 */
function* cape(m: PlayerApi, roaming: () => boolean, cautious: () => boolean): ScriptSteps {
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
      // read on the emote's tick, e.g. a fighter dead by then
      const forced = capePlan(m, roaming, onTime).forced;
      m.note(`${plan.cape} at ${m.time.toFixed(1)}${forced ? " with the guaranteed interface" : ""}`);
      yield* capeToEnd(m, ...(forced ? guaranteedInterface(m) : []));
      break;
    }
    yield* m.wait();
  }
}

/**
 * Walks over beside the healer player, and dark bows the 42s fighter again if it survives the first shot and comes in
 * range and sight, as late as a tick before the cape's click (user). The main doesn't hold for it, since a healer
 * spawning at 48.0 would lure onto them. The cape goes on while waiting, so a late shot doesn't hold the emote.
 */
function* darkBowFighterAgain(m: PlayerApi, cape: () => Cape): ScriptSteps {
  const capeClick = xSevenCapeAt(m);
  const before = () => m.time < capeClick - TICK / 2;
  yield* m.send(m.clicks.walk(BY_THE_HEALER));
  while (before()) {
    const fighter = livingSpawnedFrom(m, "fighter", FIGHT.lastSpawn);
    if (fighter === undefined || ownHitsKill(m, fighter)) {
      break;
    }
    const from = m.me.position;
    if (canShoot(m, fighter)) {
      // a walk toward the fighter mustn't make the cape late
      const off = () => !before() || !sameTile(m.me.position, from);
      yield* stopWhen(off, attackOnce(m, fighter, { loadout: "dark-bow" }));
      // the attack goes on until the fighter dies, so a click back drops it before it pulls the main after it
      if (before()) {
        yield* m.send(m.clicks.walk(BY_THE_HEALER));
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

// Whether the standing main's dark bow is ready, and the fighter in sight now and in range and sight after its next step,
// which comes before the click lands. Then the shot doesn't pull the main off their tile (user).
function canShoot(m: PlayerApi, fighter: CombatNpcView): boolean {
  if (m.me.destination !== null || m.me.attackReadyOn > m.tick + 1 || nearSpawnInSight(m)) {
    return false;
  }
  const from = m.me.position;
  const roles: Role[] = ["attacker", "defender", "healer", "collector"];
  const target = roles.flatMap((role) => m.game.players(role)).find(({ slot }) => slot === fighter.target);
  const next = target === undefined ? fighter.position : penanceStep(m, fighter.position, target.position);
  const sees = (at: Tile) => m.game.lineOfSight(from, at);
  return sees(fighter.position) && sees(next) && chebyshev(next, from) <= DARK_BOW_RANGE;
}

// Whether a shot would stop the main in the healer spawn's sight around a spawn, so the fresh healer lures onto them
function nearSpawnInSight(m: PlayerApi): boolean {
  if (!m.game.healerSpawnCanSee(m.me.position)) {
    return false;
  }
  const next = m.game.nextSpawnCheck;
  const spawning = m.game.healersOut < m.game.healersTotal;
  return (
    (spawning && next - m.tick <= SPAWN_TARGET_TICKS) || m.tick - (next - waveTick(SPAWN_CHECKS)) <= SPAWN_TARGET_TICKS
  );
}

/**
 * Wave 7 X. Takes arrows and runs up the west side, killing fighters out of the healers' sight in the first call. Claw
 * specs the 30s and 36s fighters and dark bows the 42s fighter, then walks over beside the healer player and stalls with
 * the strength cape for a 66.0 end, or later when the wave runs late, forcing the wave end on the last death.
 */
export default teammateScript({
  id: "w7-x-main",
  name: "X main",
  role: "attacker",
  waves: [7],
  formats: ["DuoAtt"],
  *run(m) {
    m.keepCalling();
    yield* fightWestThenDarkBow(m, FIGHT);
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
