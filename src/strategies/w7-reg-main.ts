import {
  chebyshev,
  teammateScript,
  tile,
  type CombatNpcView,
  type HealerView,
  type PlayerApi,
  type ScriptSteps,
  type ItemKind,
  type Tile,
} from "ba-sim";
import {
  bowFor,
  clawsBefore,
  cleanUpFrom,
  darkBowLast,
  deathAfter,
  fightCombatNpcs,
  fightOrBringRps,
  holdWaveEndCheck,
  narniaCalled,
  narniaRps,
  rpCalledBy,
  spawnedFrom,
  stopWhen,
  takeArrows,
  type FightPlan,
  type RpLures,
} from "ba-sim/strats";

// west of the ranger spawn, headed for at once, so first call healers don't relure onto the main (user)
const WEST_HOME = tile(16, 44);
// the run-up's turn south, which reaches it soonest without the healer spawn's sight (recording)
const RUN_UP_TURN = tile(26, 25);
const FIRST_CALL_END = 30.6;
// the fighters the main claw specs spawn then (user)
const SPECCED_SPAWNS = [30.0, 36.0];
const LAST_SPAWN = 42.0;
const DARK_BOW_TILE = tile(26, 38);
const LEAVE_FOR_DARK_BOW = 37.2;
// a fighter left alive at 37.2 gets finished until this, which still reaches the dark bow tile by 42.0
const LATEST_LEAVE = 39.0;
const CANNON_SIDE = tile(37, 31);
// the best place to wait for the 60.0 healer spawn (user), reached by the recording's route
const TOWARD_SIXTY_WAIT = tile(36, 32);
const SIXTY_WAIT = tile(43, 30);
const TO_SIXTY_WAIT = 52.8;
// out of the usual relure range, so the 48s doesn't lure onto the main (user)
const OUT_OF_RELURE_RANGE = tile(41, 30);
// 2 ticks from there reach the wait tile on 60.0
const STEP_TO_SIXTY_WAIT = 58.8;
// wave 7's last healer, which spawns at 60.0
const SIXTY_HEALER = 7;
// after the 60s spawn, from the user's recording
const STALL_TILE = tile(42, 29);
// an rp healer that follows the main from then gets brought to the cannon (user)
const GOAL_END = Math.round(75.0 / 0.6);
const RP_LURES: RpLures = { from: 30.0, byTick: GOAL_END, until: TO_SIXTY_WAIT };
type Cape = "woodcutting-cape" | "cooking-cape";
const ON_TIME_CAPE: Cape = "woodcutting-cape";
const LATE_SPAWN_CAPE: Cape = "cooking-cape";

const specced = (npc: CombatNpcView) =>
  npc.kind === "fighter" && SPECCED_SPAWNS.some((at) => spawnedFrom(npc, at) && !spawnedFrom(npc, at + 6));

/**
 * Wave 7 reg. Takes arrows and runs up the west side, killing fighters and helping with rangers, out of the healers'
 * sight in the first call. Claw specs the 30s and 36s fighters and dark bows the 42s fighter, which the 2nd attacker
 * finishes if it lives. Then waits by the cannon for the 60.0 healer spawn, stalls with the woodcutting cape and forces
 * the wave end on the last death. An rp healer that follows the main from 30.0 gets pulled to the cannon instead, and the
 * 2nd attacker fights the rest (user).
 */
export default teammateScript({
  id: "w7-reg-main",
  name: "W7 reg main",
  role: "attacker",
  waves: [7],
  *run(m) {
    m.keepCalling();
    if (!(yield* fightOrBringRps(m, RP_LURES, (resumed) => fight(m, resumed)))) {
      yield* m.walkTo(CANNON_SIDE);
      // the cannon side reaches combat npcs that wander up from the south (user)
      yield* cleanUpFrom(m, CANNON_SIDE, TO_SIXTY_WAIT);
      yield* m.waitUntilTime(TO_SIXTY_WAIT);
      yield* m.walkTo(TOWARD_SIXTY_WAIT);
    }
    yield* m.walkTo(OUT_OF_RELURE_RANGE);
    yield* m.waitUntilTime(STEP_TO_SIXTY_WAIT);
    yield* m.walkTo(SIXTY_WAIT);
    yield* m.waitUntil(() => m.game.healers.some(({ id }) => id === SIXTY_HEALER), Infinity);
    // a tick to react to the spawn, as recorded
    yield* m.wait();
    yield* m.startWalking(STALL_TILE);
    // The main waits for the 60s, so the cape can't hold back a spawn. It capes even after a late spawn call, since
    // skipping the cape then ended waves later (69 vs 71% by 81.0 over 200 seeds).
    yield* capeWithGuaranteedInterface(m);
    yield* holdWithSecondCape(m);
  },
});

/**
 * Takes arrows, fights in the first call from the west and after it anywhere, then dark bows the 42s fighter. With the
 * 2nd attacker gone with an rp healer, it fights every fighter and ranger left instead (user).
 */
function* fight(m: PlayerApi, resumed: boolean): ScriptSteps {
  const plan: FightPlan = {
    prefer: "fighter",
    loadout: (npc) => (specced(npc) ? "claws" : bowFor(m, npc)),
    spec: specced,
    specFirst: true,
    ready: clawsBefore(m, SPECCED_SPAWNS),
    home: WEST_HOME,
    // a bow shot brings the 30s fighter closer before its spec (user)
    tagFresh: (npc) =>
      npc.kind === "fighter" && spawnedFrom(npc, SPECCED_SPAWNS[0]!) && !spawnedFrom(npc, SPECCED_SPAWNS[1]!),
  };
  // Only what's in bow range during the first call, walking on toward home between attacks, so the main gets
  // west soon and keeps hitting (user). Combat npcs left alone would wander the arena.
  if (!resumed) {
    yield* takeArrows(m, RUN_UP_TURN);
    yield* m.waitUntilOn(RUN_UP_TURN);
    yield* m.startWalking(WEST_HOME);
    yield* fightCombatNpcs(m, { ...plan, chase: false, kiteTo: WEST_HOME, done: () => m.time >= FIRST_CALL_END });
  }
  const fighterAlive = () => m.game.combatNpcs.some(({ kind, dying }) => kind === "fighter" && !dying);
  const alone = () => rpCalledBy(m, "attacker");
  yield* fightCombatNpcs(m, {
    ...plan,
    done: () =>
      alone()
        ? m.game.combatNpcsToSpawn === 0 && m.game.combatNpcs.every(({ dying }) => dying)
        : (m.time >= LEAVE_FOR_DARK_BOW && !fighterAlive()) || m.time >= LATEST_LEAVE,
  });
  if (!alone()) {
    yield* m.send(m.clicks.walk(DARK_BOW_TILE));
    yield* darkBowLast(m, "fighter", LAST_SPAWN);
  }
}

type Late = "spawn" | "end" | null;

// the healer player's late call: a reserve later than the code's, e.g. "54sp", or a rough end, e.g. "81+" (user)
function lateCall(m: PlayerApi): Late {
  const calls = m.chatMessages.filter(({ role }) => role === "healer").map(({ text }) => text);
  if (calls.some((text) => text.endsWith("sp"))) {
    return "spawn";
  }
  return calls.some((text) => text.endsWith("+")) ? "end" : null;
}

/**
 * Returns the cape to stall with: the cooking cape after a late spawn call, which leaves the shooters more time for red
 * eggs (user), else the woodcutting cape, which can still end on 75.0. A cooking cape after "81+" too, or the achievement
 * cape after a late spawn, ended fewer waves by 78.0 or 81.0 over 200 seeds.
 */
function capeFor(m: PlayerApi, late: Late): Cape {
  // a narnia rp means a late end, with time for the reds (user)
  const longer = late === "spawn" || narniaCalled(m);
  return longer && m.me.canStall(LATE_SPAWN_CAPE) ? LATE_SPAWN_CAPE : ON_TIME_CAPE;
}

type CapeItem = Extract<ItemKind, `${string}-cape`>;

// the food counts the healer player's spam on a narnia rp may take
const SPAM_FOODS = [1, 2, 3, 4, 5, 6, 7, 8];

// the stalls of the main's capes, in ticks
const CAPE_STALLS: Partial<Record<CapeItem, number>> = {
  "achievement-cape": 32,
  "cooking-cape": 25,
  "woodcutting-cape": 20,
  "strength-cape": 15,
  "herblore-cape": 14,
  "ranging-cape": 9,
};

/**
 * Holds the wave end check, and capes again once the collector reloads the hopper after the first stall while a narnia
 * rp lives. The stall keeps the reds from running out, so the 60s takes them while the healer player goes for the narnia rp
 * (user).
 */
function* holdWithSecondCape(m: PlayerApi): ScriptSteps {
  let emptied = false;
  const reloaded = () => {
    const stalled = m.game.stallEndsOn !== null && m.game.stallEndsOn > m.game.tick;
    emptied ||= !stalled && m.game.eggsLoaded("red") === 0;
    return emptied && m.game.eggsLoaded("red") > 0 && narniaRps(m, GOAL_END).length > 0;
  };
  if (!(yield* stopWhen(reloaded, holdWaveEndCheck(m)))) {
    return;
  }
  const cape = secondCape(m);
  if (cape !== undefined) {
    m.note(`second cape: ${cape}`);
    while (m.me.interfacesUp > 0) {
      yield* m.send(m.clicks.closeInterface());
    }
    yield* m.send(...m.clicks.wield(cape), m.clicks.capeEmote());
    yield* m.waitUntil(() => m.me.idle, Infinity);
  }
  yield* holdWaveEndCheck(m);
}

// The longest carried cape whose stall ends by the rough wave end, since a stall past the last death holds the end back.
// None when the end is too close.
function secondCape(m: PlayerApi): CapeItem | undefined {
  const ticks = roughEnd(m) - m.game.tick;
  return (Object.entries(CAPE_STALLS) as [CapeItem, number][])
    .filter(([cape, stall]) => m.me.inventory.includes(cape) && stall <= ticks)
    .sort((a, b) => b[1] - a[1])[0]?.[0];
}

// The main's guess at the wave end: the healer player runs to each narnia rp and feeds it a food a tick until it dies.
// A guess on the early side, since a stall past the last death holds the end back.
function roughEnd(m: PlayerApi): number {
  const healerPlayer = m.game.players("healer")[0]?.position ?? m.me.position;
  const run = (at: Tile) => Math.ceil(chebyshev(healerPlayer, at) / 2);
  const spammed = (healer: HealerView) =>
    Math.min(...SPAM_FOODS.map((foods) => deathAfter(healer, foods, m.game.tick, run(healer.position))));
  return Math.max(m.game.tick, ...narniaRps(m, GOAL_END).map(spammed));
}

/**
 * Tells the new call, then wears the cape with the note and the tablet read and the emote. Their second interface comes
 * after the cape's stall and holds the check, so the emote goes a tick sooner than the recording's 62.4 for 75.0 (user).
 */
function* capeWithGuaranteedInterface(m: PlayerApi): ScriptSteps {
  if (m.toTell !== null) {
    yield* m.send(m.clicks.tell(m.toTell));
  } else {
    yield* m.wait();
  }
  const late = lateCall(m);
  const cape = capeFor(m, late);
  if (late !== null) {
    m.note(`late ${late}: ${cape}`);
  }
  const wear = m.me.inventory.includes(cape) ? m.clicks.wield(cape) : [];
  yield* m.send(...wear, ...m.clicks.read("scrawled-note"), ...m.clicks.read("stone-tablet"), m.clicks.capeEmote());
  yield* m.waitUntil(() => m.me.idle, Infinity);
}
