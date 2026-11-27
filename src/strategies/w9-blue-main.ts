import {
  sameTile,
  teammateScript,
  tile,
  type CombatNpcView,
  type PlayerApi,
  type ScriptSteps,
  type Tile,
} from "ba-sim";
import {
  badBlue,
  bothLeadRps,
  bowFor,
  CAPE_FROM,
  clawsBefore,
  endsSoon,
  fightCombatNpcs,
  type FightPlan,
  guaranteedInterface,
  holdWaveEndCheck,
  lastHealerOut,
  MAIN_RENDER_TILE,
  spawnedFrom,
  takeArrows,
} from "ba-sim/strats";

// west of the ranger spawn, headed for at once, so first call healers don't relure onto the main (user)
const WEST_HOME = tile(16, 44);
// the run-up's turn south, which reaches it soonest without the healer spawn's sight (recording)
const RUN_UP_TURN = tile(26, 25);
const FIRST_CALL_END = 30.6;
// the healer player's call for Nuff's, when the first call's spare food goes on the 30s (user)
const NUFF_CALL = "nuff";
const NUFF_CLICK = 30.0;
// Nuff's holds the call change until then at the latest
const TELL_BY = 32.4;
// the main claw specs the fighters that spawn then, the reserves (user)
const SPECCED_SPAWNS = [42.0, 48.0];
// the 2nd attacker cleans up a fighter still alive then (recording: the main left at 48.6)
const LATEST_LEAVE = 51.0;
const TO_CAVE = 41.4;
const CAVE_SIDE = tile(23, 46);
// the route to the horn of glory platform, as recorded, with the cooking cape worn from its second leg
const TO_MIDDLE = [tile(28, 37), tile(32, 33)];
const PLATFORM = tile(46, 20);
// the latest the main turns back from the platform and still stands on its render tile for the 58.8 cape
const RENDER_BY = 55.2;
// the note, tablet and cooking cape emote clicked then hold the call and spawn checks until 75.0 (recording)
const CAPE_CLICK = 58.8;
// the soonest the main stands on the platform after the 48s claw spec (user), when it starts wearing the cape for the
// healer player's called end so far
const WEAR_FROM = 57.0;
// the healer player's last recheck of the end shows then, which the achievement cape's stall holds up to 79.2 (user)
const LATE_CAPE_FROM = 58.2;
const LATEST_CAPE = 59.4;
// the achievement cape's stall ends this long after its click
const ACHIEVEMENT_STALL = 19.8;
const ON_TIME = 75.0;
const TICK = 0.6;

const specced = (npc: CombatNpcView) =>
  npc.kind === "fighter" && SPECCED_SPAWNS.some((at) => spawnedFrom(npc, at) && !spawnedFrom(npc, at + 6));

/**
 * Wave 9 blue. Takes arrows and runs up the west side, killing fighters and helping with rangers, and studies Nuff's
 * at 30.0 when the healer player calls for it, so the first call's spare food lands on the 30s. Claw specs the 42s and
 * 48s fighters, then walks to the horn of glory platform with the healers lured onto it, or else renders by the
 * cannon, so the 2nd attacker and collector can both lead rps to the platform (user). Capes there so the stall holds
 * until the healer player's called end, 75.0 unless it calls later.
 */
export default teammateScript({
  id: "w9-blue-main",
  name: "W9 blue main",
  role: "attacker",
  waves: [9],
  *run(m) {
    m.keepCalling();
    yield* fight(m);
    for (const spot of TO_MIDDLE) {
      yield* m.walkTo(spot);
    }
    if (badBlue(m)) {
      yield* capeAfterTheEighth(m);
      yield* holdWaveEndCheck(m);
      return;
    }
    const stand = yield* platformUnlessBothLead(m);
    yield* cape(m, stand);
    yield* holdWaveEndCheck(m);
  },
});

function* fight(m: PlayerApi): ScriptSteps {
  const plan: FightPlan = {
    prefer: "fighter",
    loadout: (npc) => (specced(npc) ? "claws" : bowFor(m, npc)),
    spec: specced,
    specFirst: true,
    ready: clawsBefore(m, SPECCED_SPAWNS),
    home: WEST_HOME,
    // a tagged fighter comes to the main, often into the 2nd attacker's venator bounces (user)
    tagFresh: (npc) => npc.kind === "fighter" && !specced(npc),
  };
  yield* takeArrows(m, RUN_UP_TURN);
  yield* m.waitUntilOn(RUN_UP_TURN);
  yield* m.startWalking(WEST_HOME);
  const firstCall = { ...plan, chase: false, kiteTo: WEST_HOME };
  yield* fightCombatNpcs(m, { ...firstCall, done: () => m.time >= NUFF_CLICK - 0.3 });
  if (nuffCalled(m) && m.me.canStall("nuffs-study")) {
    yield* m.stall("nuffs-study");
    m.note("studied Nuff's");
  }
  yield* fightCombatNpcs(m, { ...firstCall, done: () => m.time >= FIRST_CALL_END });
  // the collector needs the second egg call at once, in case it's blue
  yield* m.waitUntil(() => m.toTell !== null || m.time >= TELL_BY);
  if (m.toTell !== null) {
    yield* m.send(m.clicks.tell(m.toTell));
  }
  // After its 48s claw spec, the main leaves all combat to the 2nd attacker (user). A spec on the way shows as its XP drop.
  const specDone = () => {
    const last = m.game.combatNpcs.find((npc) => npc.kind === "fighter" && spawnedFrom(npc, SPECCED_SPAWNS[1]!));
    const hit = ({ target }: { target: { kind: string; id: number } | null }) =>
      target?.kind === "fighter" && target.id === last?.id;
    return last !== undefined && (last.dying || m.me.xpDrops.some(hit));
  };
  yield* fightCombatNpcs(m, { ...plan, done: () => m.time >= TO_CAVE });
  // the reserve fighters spawn in the cave, so the main specs them from beside it (recording)
  yield* fightCombatNpcs(m, { ...plan, home: CAVE_SIDE, done: () => specDone() || m.time >= LATEST_LEAVE });
}

/**
 * Walks to the platform with the cooking cape worn, and turns back to render by the cannon when the 2nd attacker and
 * collector both need to lead rps away and no healer is lured onto the main (user). Returns the tile the main capes on.
 */
function* platformUnlessBothLead(m: PlayerApi): ScriptSteps<Tile> {
  yield* m.send(...m.clicks.wield("cooking-cape"), m.clicks.walk(PLATFORM));
  const renders = () => !healerOnMe(m) && bothLeadRps(m);
  yield* m.waitUntil(() => renders() || m.time >= RENDER_BY);
  if (!renders()) {
    return PLATFORM;
  }
  m.note("main renders by the cannon");
  yield* m.send(m.clicks.walk(MAIN_RENDER_TILE));
  return MAIN_RENDER_TILE;
}

// the last end the healer player typed in friends chat, e.g. "78"
function calledEnd(m: PlayerApi): number | null {
  const typed = m.chatMessages.filter(({ role, text }) => role === "healer" && /^\d+(\.\d)?$/.test(text)).at(-1);
  return typed === undefined ? null : Number(typed.text);
}

/**
 * Capes so the stall holds the call and spawn checks until the healer player's called end: the cooking cape with the
 * note and tablet for 75.0, else the achievement cape, whose stall ends 19.8s after its click, up to 79.2 (user). It
 * wears the cape for the latest call a tick ahead of the emote.
 */
function* cape(m: PlayerApi, stand: Tile): ScriptSteps {
  yield* m.waitUntilTime(WEAR_FROM);
  for (;;) {
    const { cape, click, end, forced } = capeForCall(m);
    if (m.me.inventory.includes(cape)) {
      yield* m.send(...m.clicks.wield(cape));
      continue;
    }
    // a cape on the way lets healers bounce off the main, so it waits to stand there, until the last click that still
    // holds 60.0 (user)
    const standing = sameTile(m.me.position, stand);
    if ((m.time >= click - TICK / 2 && standing) || m.time >= LATEST_CAPE - TICK / 2) {
      if (!standing) {
        m.note("caped on the way");
      }
      if (cape === "achievement-cape") {
        m.note(`achievement cape for ${end}${forced ? " with the guaranteed interface" : ""}`);
      }
      yield* m.send(...(forced ? guaranteedInterface(m) : []), m.clicks.capeEmote());
      break;
    }
    yield* m.wait();
  }
  yield* m.waitUntil(() => m.me.idle, Infinity);
}

// The cape for the healer player's called end so far, when to click its emote, and whether the note and tablet go with
// it. Their second holds the check a tick past the stall, so a forced achievement cape goes a tick sooner, which only
// fits ends after 78.0 since the call is final at 58.2. A 78.0 cape goes without them, its last deaths due on its check.
function capeForCall(m: PlayerApi) {
  const end = calledEnd(m);
  if (end === null || end <= ON_TIME || !m.me.canStall("achievement-cape")) {
    return { cape: "cooking-cape", click: CAPE_CLICK, end, forced: true } as const;
  }
  const forced = end - ACHIEVEMENT_STALL - TICK >= LATE_CAPE_FROM - TICK / 2;
  const unforced = Math.max(end - ACHIEVEMENT_STALL, LATE_CAPE_FROM);
  const click = Math.min(forced ? end - ACHIEVEMENT_STALL - TICK : unforced, LATEST_CAPE);
  return { cape: "achievement-cape", click, end, forced } as const;
}

function healerOnMe(m: PlayerApi, ids?: readonly number[]): boolean {
  return m.game.healers.some(
    ({ id, dying, zombie, target }) =>
      (ids === undefined || ids.includes(id)) &&
      !dying &&
      !zombie &&
      target?.kind === "player" &&
      sameTile(target.position, m.me.position),
  );
}

// a bad blue's 8th healer spawns at 66.0, and the main takes it from here unless rps lured onto it keep it west (user)
const EIGHTH_LURE = tile(43, 30);
// a tile south-west of the lure tile, where the main capes once the 8th is out (user)
const EIGHTH_CAPE = tile(42, 29);
// where the main holds its rps by the cannon, with the 2nd attacker taking the 8th (recording)
const RP_HOLD = tile(40, 31);
// the 30s, 36s and 42s
const RPS = [5, 6, 7];

/**
 * Bad blue (user): walks to the east cannon with the cooking cape worn, and waits there until the 8th healer spawns,
 * since the cape's stall would hold its spawn check. It waits on (43,30) to take the 8th, or on (40,31) with an rp lured
 * onto it. Then it capes with the note and tablet, whose second interface holds the check after the stall.
 */
function* capeAfterTheEighth(m: PlayerApi): ScriptSteps {
  const takesTheEighth = !healerOnMe(m, RPS);
  m.note(takesTheEighth ? "main takes the 8th" : "main holds its rps");
  yield* m.send(...m.clicks.wield("cooking-cape"), m.clicks.walk(takesTheEighth ? EIGHTH_LURE : RP_HOLD));
  // the cape holds the checks for an 84.0-87.0 end, so a sooner 8th still waits for it, and the step south-west goes
  // on the 66.0 spawn, a tick ahead of the cape (recording 1)
  yield* m.waitUntil(() => lastHealerOut(m) && m.time >= CAPE_FROM - TICK, Infinity);
  if (takesTheEighth) {
    yield* m.send(m.clicks.walk(EIGHTH_CAPE));
  }
  yield* m.waitUntilTime(CAPE_FROM);
  yield* m.send(...m.clicks.read("scrawled-note"), ...m.clicks.read("stone-tablet"), m.clicks.capeEmote());
  yield* m.waitUntil(() => m.me.idle, Infinity);
  yield* herbloreAfterReload(m);
}

// the ticks the main gives the collector to reload once the cooking cape's stall ends
const RELOAD_WAIT = 4;

/**
 * Bad blue, a wave not about to end (user): once the collector reloads the cannon after the cooking cape, capes again
 * with the short herblore cape, whose stall dupes the reloaded reds and takes the wave a little past 90.0.
 */
function* herbloreAfterReload(m: PlayerApi): ScriptSteps {
  // the collector only reloads when the wave looks really bad, so the main holds the check at once otherwise
  if (!m.me.canStall("herblore-cape") || endsSoon(m)) {
    return;
  }
  // the stall's shots leave the count once it ends, so a reload shows after that
  yield* m.waitUntil(() => (m.game.stallEndsOn ?? 0) <= m.game.tick, Infinity);
  const reloaded = yield* m.waitUntil(() => m.game.eggsLoaded("red") > 0, RELOAD_WAIT);
  if (!reloaded) {
    return;
  }
  m.note("herblore cape after the reload");
  yield* m.wearForStall("herblore-cape");
  yield* m.stall("herblore-cape", ...guaranteedInterface(m));
  yield* m.waitUntil(() => m.me.idle, Infinity);
}

function nuffCalled(m: PlayerApi): boolean {
  return m.chatMessages.some(({ role, text }) => role === "healer" && text.toLowerCase() === NUFF_CALL);
}
