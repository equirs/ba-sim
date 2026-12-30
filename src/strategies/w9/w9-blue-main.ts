import { attackerScript, tile, type CombatNpcView, type AttackerApi, type ScriptSteps, type Tile } from "ba-sim";
import { bowFor, clawsBefore, fightCombatNpcs, type FightPlan, takeArrows } from "ba-sim/utils/attacker";
import { sameTile, TICK } from "ba-sim/utils/basics";
import { heardChat, lastTypedTime, NUFF_CALL } from "ba-sim/utils/calls";
import { runUpWest } from "ba-sim/utils/movement";
import { lastHealerOut, spawnedFrom, followsMe } from "ba-sim/utils/penance";
import { capeToEnd, guaranteedInterface, holdWaveEndCheck, holdWithMoreTime } from "ba-sim/utils/wave-end";
import { badBlue, bothLeadRps, CAPE_FROM, endsSoon, LURE_CALL, MAIN_RENDER_TILE } from "ba-sim/presets";
import { MAIN_FAR_WEST, RESERVE_STALL, RESERVE_WAIT, RUN_UP_WEST_START } from "ba-sim/tiles";
import { FIRST_CALL_CHANGE } from "ba-sim/mechanics";
// path to the horn platform, equip cooking cape for the second leg
const TO_MIDDLE = [tile(28, 37), tile(32, 33)];

/**
 * Grab arrows, run up west side, fighters first. Nuff's at 30.0 if healer calls for it, so their spare food lands on
 * the 30s. Claw spec 42s and 48s fighters.
 * Lead any lured healers to the horn platform, otherwise render by the cannon so 2a and coll can both lead rps there.
 * Cape for 75.0, or whatever later end healer calls.
 */
export default attackerScript({
  id: "w9-blue-main",
  name: "Blue main",
  role: "attacker",
  waves: [9],
  formats: ["DuoAtt"],
  *run(m) {
    m.keepCalling();
    yield* fight(m);
    for (const spot of TO_MIDDLE) {
      yield* m.walkTo(spot);
    }
    if (badBlue(m)) {
      yield* capeAfterTheEighth(m);
      yield* holdWithMoreTime(m);
      return;
    }
    const stand = yield* platformUnlessBothLead(m);
    yield* cape(m, stand);
    yield* holdWaveEndCheck(m);
  },
});

const NUFF_CLICK = 30.0;
// Nuff's can't hold the call past this
const TELL_BY = 32.4;
const SPECCED_SPAWNS = [42.0, 48.0];
// leave now even if a fighter is alive, 2a cleans it up
const LATEST_LEAVE = 51.0;
const TO_CAVE = 41.4;
const CAVE_SIDE = tile(23, 46);
const specced = (npc: CombatNpcView) =>
  npc.kind === "fighter" && SPECCED_SPAWNS.some((at) => spawnedFrom(npc, at) && !spawnedFrom(npc, at + 6));

function* fight(m: AttackerApi): ScriptSteps {
  const plan: FightPlan = {
    prefer: "fighter",
    loadout: (npc) => (specced(npc) ? "claws" : bowFor(m, npc)),
    spec: specced,
    specFirst: true,
    ready: clawsBefore(m, SPECCED_SPAWNS),
    home: MAIN_FAR_WEST,
    // tag fighters to bring them over, often into 2a's venator bounces
    tagFresh: (npc) => npc.kind === "fighter" && !specced(npc),
  };
  yield* takeArrows(m, RUN_UP_WEST_START);
  yield* runUpWest(m, MAIN_FAR_WEST);
  const firstCall = { ...plan, chase: false, kiteTo: MAIN_FAR_WEST };
  yield* fightCombatNpcs(m, { ...firstCall, done: () => m.time >= NUFF_CLICK - 0.3 });
  if (nuffCalled(m) && m.me.canStall("nuffs-study")) {
    yield* m.stall("nuffs-study");
    m.note("studied Nuff's");
  }
  yield* fightCombatNpcs(m, { ...firstCall, done: () => m.time >= FIRST_CALL_CHANGE });
  // tell the second egg call right away, coll needs to know if it's blue
  yield* m.waitUntil(() => m.toTell !== null || m.time >= TELL_BY);
  if (m.toTell !== null) {
    yield* m.send(m.clicks.tell(m.toTell));
  }
  // Leave all combat to 2a after your 48s spec. The xp drop shows whether it hit.
  const specDone = () => {
    const last = m.game.combatNpcs.find((npc) => npc.kind === "fighter" && spawnedFrom(npc, SPECCED_SPAWNS[1]!));
    const hit = ({ target }: { target: { kind: string; id: number } | null }) =>
      target?.kind === "fighter" && target.id === last?.id;
    return last !== undefined && (last.dying || m.me.xpDrops.some(hit));
  };
  yield* fightCombatNpcs(m, { ...plan, done: () => m.time >= TO_CAVE });
  // late fighters spawn in the cave, so spec from beside it
  yield* fightCombatNpcs(m, { ...plan, home: CAVE_SIDE, done: () => specDone() || m.time >= LATEST_LEAVE });
}

function nuffCalled(m: AttackerApi): boolean {
  return heardChat(m, NUFF_CALL, { role: "healer" });
}

// hold rps here on the cannon ramp, coll takes the 8th
const RP_HOLD = tile(40, 31);
// 30s, 36s and 42s
const RPS = [5, 6, 7];

/**
 * Bad blue: go to the east cannon with cooking cape on, wait until the 8th spawns since the stall would delay it. Stand
 * on (43,30) to take the 8th. If you have an rp, stand on (40,31) and call for coll to lure the 8th instead. Then cape
 * with note and tablet to hold the check after the stall.
 */
function* capeAfterTheEighth(m: AttackerApi): ScriptSteps {
  const takesTheEighth = !healerOnMe(m, RPS);
  m.note(takesTheEighth ? "main takes the 8th" : "main holds its rps");
  yield* m.send(...m.clicks.wield("cooking-cape"), m.clicks.walk(takesTheEighth ? RESERVE_WAIT : RP_HOLD));
  if (!takesTheEighth) {
    yield* m.waitUntilOn(RP_HOLD);
    m.chat(LURE_CALL, "public");
  }
  // Step sw as the 8th spawns, so it stops north of the cannon on its way to you. The cape is for an 84.0-87.0 end, so
  // even if the 8th is early, wait until then.
  yield* m.waitUntil(() => lastHealerOut(m), Infinity);
  if (takesTheEighth) {
    yield* m.startWalking(RESERVE_STALL);
  }
  yield* m.waitUntilTime(CAPE_FROM);
  yield* capeToEnd(m, ...m.clicks.read("scrawled-note"), ...m.clicks.read("stone-tablet"));
  yield* herbloreAfterReload(m);
}

function healerOnMe(m: AttackerApi, ids?: readonly number[]): boolean {
  return m.game.healers.some(
    (healer) =>
      (ids === undefined || ids.includes(healer.id)) && !healer.dying && !healer.zombie && followsMe(m, healer),
  );
}

// how long to give coll to reload after the cooking cape
const RELOAD_WAIT = 4;

/**
 * Bad blue and the wave isn't about to end: once coll reloads after the cooking cape, herblore cape. Dupes the reloaded
 * reds, takes the wave a bit past 90.0.
 */
function* herbloreAfterReload(m: AttackerApi): ScriptSteps {
  if (!m.me.canStall("herblore-cape")) {
    return;
  }
  // eggs shot during the stall leave the count once it ends, so you can only see a reload after that
  yield* m.waitUntil(() => (m.game.stallEndsOn ?? 0) <= m.game.tick, Infinity);
  // coll only reloads if the wave looks really bad, otherwise hold the check right away
  if (endsSoon(m)) {
    return;
  }
  const reloaded = yield* m.waitUntil(() => m.game.eggsLoaded("red") > 0, RELOAD_WAIT);
  if (!reloaded) {
    return;
  }
  m.note("herblore cape after the reload");
  yield* m.wearForStall("herblore-cape");
  yield* m.stall("herblore-cape", ...guaranteedInterface(m));
}

const PLATFORM = tile(46, 20);
// latest you can turn back from the platform and still make the render tile for the 58.8 cape
const RENDER_BY = 55.2;

/**
 * Walk to the platform with cooking cape on. Turn back to render by the cannon if 2a and coll are both leading rps and
 * nobody is on you. Returns the tile to cape on.
 */
function* platformUnlessBothLead(m: AttackerApi): ScriptSteps<Tile> {
  yield* m.send(...m.clicks.wield("cooking-cape"), m.clicks.walk(PLATFORM));
  const renders = () => !healerOnMe(m) && bothLeadRps(m);
  yield* m.waitUntil(() => renders() || m.time >= RENDER_BY);
  if (!renders()) {
    return PLATFORM;
  }
  m.note("main renders by the cannon");
  yield* m.startWalking(MAIN_RENDER_TILE);
  return MAIN_RENDER_TILE;
}

// earliest you'd be on the platform after the 48s spec, equip the cape for whatever end healer has called so far
const WEAR_FROM = 57.0;
const LATEST_CAPE = 59.4;

/**
 * Cape so the stall lasts until healer's called end. Cooking with note and tablet for 75.0, otherwise achievement,
 * which ends 19.8s after the click (79.2 at most). Equip it a tick before emoting.
 */
function* cape(m: AttackerApi, stand: Tile): ScriptSteps {
  yield* m.waitUntilTime(WEAR_FROM);
  for (;;) {
    const { cape, click, end, forced } = capeForCall(m);
    if (m.me.inventory.includes(cape)) {
      yield* m.send(...m.clicks.wield(cape));
      continue;
    }
    // caping early lets healers bounce off you, so wait until you're standing there, up to the last click that still
    // holds 60.0
    const standing = sameTile(m.me.position, stand);
    if ((m.time >= click - TICK / 2 && standing) || m.time >= LATEST_CAPE - TICK / 2) {
      if (!standing) {
        m.note("caped on the way");
      }
      if (cape === "achievement-cape") {
        m.note(`achievement cape for ${end}${forced ? " with the guaranteed interface" : ""}`);
      }
      yield* capeToEnd(m, ...(forced ? guaranteedInterface(m) : []));
      break;
    }
    yield* m.wait();
  }
}

// click note, tablet and cooking cape here to hold call and spawn checks until 75.0
const CAPE_CLICK = 58.8;
// healer's last call for the end is in by now, achievement cape can hold up to 79.2
const LATE_CAPE_FROM = 58.2;
// achievement cape's stall ends this long after the click
const ACHIEVEMENT_STALL = 19.8;
const ON_TIME = 75.0;

// Which cape for the called end, when to click it, and whether to use note and tablet. They hold the check a tick past
// the stall, so you'd cape a tick sooner. That only works for ends after 78.0, since the call is final at 58.2. For
// 78.0, skip them, the last deaths land on the check.
function capeForCall(m: AttackerApi) {
  const end = calledEnd(m);
  if (end === null || end <= ON_TIME || !m.me.canStall("achievement-cape")) {
    return { cape: "cooking-cape", click: CAPE_CLICK, end, forced: true } as const;
  }
  const forced = end - ACHIEVEMENT_STALL - TICK >= LATE_CAPE_FROM - TICK / 2;
  const unforced = Math.max(end - ACHIEVEMENT_STALL, LATE_CAPE_FROM);
  const click = Math.min(forced ? end - ACHIEVEMENT_STALL - TICK : unforced, LATEST_CAPE);
  return { cape: "achievement-cape", click, end, forced } as const;
}

// last end healer typed, e.g. "78"
function calledEnd(m: AttackerApi): number | null {
  return lastTypedTime(m, "healer");
}
