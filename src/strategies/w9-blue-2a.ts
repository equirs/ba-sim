import {
  chebyshev,
  sameTile,
  teammateScript,
  tile,
  type CombatNpcView,
  type HealerView,
  type PlayerApi,
  type ScriptSteps,
  type Tile,
} from "ba-sim";
import {
  badBlue,
  BAD_BLUE_END,
  CAPE_FROM,
  holdTheStand,
  mainOn,
  shootDuringCape,
  toTheLauncherStand,
  bowFor,
  clawsBefore,
  cleanUpFrom,
  fightCombatNpcs,
  holdsUpHealer,
  mayLeaveCannon,
  ownHitsKill,
  RP_ME_NEED_RENDER,
  spawnedFrom,
  stopWhen,
  takeArrows,
  TWO_A_RENDER,
  type FightPlan,
} from "ba-sim/strats";
import { NORTH_WEST_OF_TRAP } from "ba-sim/tiles";

// west of the ranger spawn, headed for at once, so first call healers don't relure onto the 2a (user)
const RANGER_HOME = tile(16, 45);
// the run-up's turn south, which reaches it soonest without the healer spawn's sight (recording)
const RUN_UP_TURN = tile(26, 25);
const FIRST_CALL_END = 30.6;
// the 2a claw specs the rangers that spawn then, the reserves (user)
const SPECCED_SPAWNS = [42.0, 48.0];
// the 2a leaves a ranger still alive then for its cleanup
const LATEST_LEAVE = 51.0;
// the 2a chases what's left from then, once the runners have their food
const CHASE_FROM = 63.0;
const LAST_RUNNER = 9;
// west of the east cannon, which keeps the important healers out of sight, so the 2a doesn't pull an rp, and within
// render distance of the runner spawn and the trap (user, recording)
const RENDER_TILE = tile(37, 32);
// the 2a waits here, or steps back here, when a healer lured onto a teammate, often the main, would walk through the
// render tile (user). The others are for when it would walk through that too, all on y=32 or higher for the render.
const OUT_OF_THE_WAY = tile(36, 32);
const ASIDE = [OUT_OF_THE_WAY, tile(35, 32), tile(35, 33)];
const TO_RENDER_TILE = [tile(23, 37), tile(24, 36), tile(26, 32), OUT_OF_THE_WAY];
// how many of a lured healer's steps the 2a looks ahead, which leaves time to step aside before it comes
const HEALER_LOOKAHEAD = 6;
// the 2a steps off the trap food then, for the last runner's multikill
const STEP_OFF = 72.0;
// the last runner back from the west nears the trap at 70.2, and the 2a needs to be on the food by 69.0
const LEAVE_FOR_MULTI_BY = 63.6;
// north-east of the trap food, out of the way of the last runner coming back from the west, which a step west blocks
const STEP_OFF_TILE = tile(NORTH_WEST_OF_TRAP.x + 1, NORTH_WEST_OF_TRAP.y + 1);

const specced = (npc: CombatNpcView) =>
  npc.kind === "ranger" && SPECCED_SPAWNS.some((at) => spawnedFrom(npc, at) && !spawnedFrom(npc, at + 6));

/**
 * Wave 9 blue. Takes arrows and runs up the west side, killing rangers and helping with fighters, and claw specs the 42s
 * and 48s rangers. Then renders the runners and cleans up every fighter and ranger left from west of the cannon, which
 * keeps the important healers out of sight, so the collector can fetch them instead (user). Stands on the north-west trap food when the last runner goes west, and steps off at 72.0 to
 * multikill it.
 */
export default teammateScript({
  id: "w9-blue-2a",
  name: "W9 blue 2a",
  role: "attacker",
  waves: [9],
  *run(a) {
    // the 2a calls before taking arrows (user)
    a.keepCalling({ firstCall: "asap" });
    let led = yield* fight(a);
    if (badBlue(a)) {
      yield* standByTheLauncher(a);
      return;
    }
    const hold = (done: () => boolean) => (led ? a.waitUntil(done, Infinity) : holdRenderSpot(a, done));
    yield* hold(() => (a.game.runner(LAST_RUNNER)?.freeMovements.length ?? 0) > 0);
    if (a.game.runner(LAST_RUNNER)?.freeMovements[0] !== "west") {
      // a late rp lured onto the 2a still goes to the horn while the collector renders (user)
      if (
        !led &&
        (yield* stopWhen(
          () => lateLead(a),
          holdRenderSpot(a, () => false),
        ))
      ) {
        led = true;
        a.chat(RP_ME_NEED_RENDER);
        yield* leadToPlatform(a);
      }
      yield* hold(() => false);
      return;
    }
    if (led) {
      // the healer player feeds the rp on the platform first (user)
      yield* a.waitUntil(() => rpOnMe(a) === undefined || a.time >= LEAVE_FOR_MULTI_BY);
    }
    yield* a.walkTo(NORTH_WEST_OF_TRAP);
    a.note("2a holding the trap food");
    yield* a.waitUntilTime(STEP_OFF);
    yield* a.startWalking(STEP_OFF_TILE);
  },
});

// returns whether the 2a led a lured rp to the platform
function* fight(a: PlayerApi): ScriptSteps<boolean> {
  const plan: FightPlan = {
    prefer: "ranger",
    loadout: (npc) => (specced(npc) ? "claws" : bowFor(a, npc)),
    spec: specced,
    specFirst: true,
    ready: clawsBefore(a, SPECCED_SPAWNS),
    home: RANGER_HOME,
  };
  yield* takeArrows(a, RUN_UP_TURN);
  yield* a.waitUntilOn(RUN_UP_TURN);
  yield* a.startWalking(RANGER_HOME);
  yield* fightCombatNpcs(a, { ...plan, chase: false, kiteTo: RANGER_HOME, done: () => a.time >= FIRST_CALL_END });
  // the player leaves once its own hits in flight kill the last one (recording)
  const lastRangerDead = () =>
    a.game.combatNpcsToSpawn === 0 &&
    !a.game.combatNpcs.some((npc) => npc.kind === "ranger" && !npc.dying && !ownHitsKill(a, npc));
  yield* fightCombatNpcs(a, { ...plan, done: () => lastRangerDead() || a.time >= LATEST_LEAVE });
  // the main leaves combat to the 2a after its 48s spec, so whatever attacks the main goes first (user)
  yield* fightCombatNpcs(a, {
    ...plan,
    skip: (npc) => !onMain(a, npc),
    done: () => !a.game.combatNpcs.some((npc) => onMain(a, npc)),
  });
  const leads = () =>
    !badBlue(a) && rpOnMe(a) !== undefined && mayLeaveCannon(a, TWO_A_RENDER) && (a.time < WATCH_UNTIL || lateLead(a));
  const lure = yield* stopWhen(leads, renderAndCleanUp(a));
  if (lure) {
    a.chat(RP_ME_NEED_RENDER);
    yield* leadToPlatform(a);
  }
  // whatever is left gets chased down, or the wave can't end (user)
  yield* fightCombatNpcs(a, {
    ...plan,
    done: () => a.game.combatNpcsToSpawn === 0 && a.game.combatNpcs.every(({ dying }) => dying),
  });
  if (lure) {
    yield* a.walkTo(PLATFORM);
  }
  return lure;
}

// renders the runners from west of the cannon and cleans up from there, as the collector may leave the cannon (user)
function* renderAndCleanUp(a: PlayerApi): ScriptSteps {
  for (const spot of TO_RENDER_TILE) {
    yield* a.walkTo(spot);
  }
  yield* holdRenderSpot(a, () => sameTile(a.me.position, renderSpot(a)));
  yield* cleanUpFrom(a, () => renderSpot(a), CHASE_FROM);
  while (a.game.combatNpcsToSpawn > 0 && a.time < CHASE_FROM) {
    yield* stepOnto(a, renderSpot(a));
    yield* cleanUpFrom(a, () => renderSpot(a), CHASE_FROM);
  }
}

// the render tile, or the first tile beside it that no healer lured onto a teammate would walk through
function renderSpot(a: PlayerApi): Tile {
  const inTheWay = (on: Tile) =>
    a.game.healers.some(
      (healer) =>
        !healer.dying &&
        !healer.zombie &&
        healer.target?.kind === "player" &&
        !sameTile(healer.target.position, a.me.position) &&
        holdsUpHealer(a, healer, on, HEALER_LOOKAHEAD),
    );
  const spot = [RENDER_TILE, ...ASIDE].find((on) => !inTheWay(on)) ?? RENDER_TILE;
  if (!sameTile(spot, RENDER_TILE) && sameTile(a.me.position, RENDER_TILE)) {
    a.note("2a stepped out of a lured healer's way");
  }
  return spot;
}

function* holdRenderSpot(a: PlayerApi, done: () => boolean): ScriptSteps {
  while (!done()) {
    yield* stepOnto(a, renderSpot(a));
  }
}

// one tick toward the tile, or a wait on it
function stepOnto(a: PlayerApi, spot: Tile): ScriptSteps {
  const heading = a.me.destination !== null && sameTile(a.me.destination, spot);

  return sameTile(a.me.position, spot) || heading ? a.wait() : a.send(a.clicks.walk(spot));
}

function onMain(a: PlayerApi, { target, dying }: CombatNpcView): boolean {
  const main = a.game.players("attacker").find(({ name }) => name === "main attacker");
  return !dying && main !== undefined && target === main.slot;
}

// the healers the healer player rps after the restock, the 30s, 36s and 42s (user)
const RPS = [5, 6, 7];
// a lure later than this stays where it is, as the healer player's spam is on by then
const WATCH_UNTIL = 57.0;
// south from west of the cannon, away from an rp coming from the east, so it follows rather than reaching the 2a and
// spraying it (recording)
const TO_PLATFORM = [tile(36, 23), tile(46, 18)];
// onto the column of lure tile (47,23), once the main and defender stand on the platform (recording)
const PLATFORM = tile(47, 18);
const ONTO_COLUMN_AT = 58.8;

// a close lure until then still gets led to the horn, while the collector renders by the cannon
const LATE_WATCH_UNTIL = 66.0;
const COLLECTOR_RENDER = tile(42, 33);
// a late lure that far off takes too long to follow the 2a around the cannon, so the healer player feeds it there
const CLOSE = 4;

function lateLead(a: PlayerApi): boolean {
  const collector = a.game.players("collector")[0];
  const renders = (at: Tile | null) => at === null || chebyshev(at, COLLECTOR_RENDER) <= 2;
  const collectorRenders = collector !== undefined && renders(collector.position) && renders(collector.destination);
  const rp = rpOnMe(a);
  return (
    a.time < LATE_WATCH_UNTIL && collectorRenders && rp !== undefined && chebyshev(rp.position, a.me.position) <= CLOSE
  );
}

function rpOnMe(a: PlayerApi): HealerView | undefined {
  return a.game.healers.find(
    ({ id, dying, target }) =>
      RPS.includes(id) && !dying && target?.kind === "player" && sameTile(target.position, a.me.position),
  );
}

/**
 * Leads a 30s, 36s or 42s that lured onto the 2a on its way to render to the horn of glory platform, for the healer
 * player's spam, while the collector or main renders the runners from the cannon (user).
 */
function* leadToPlatform(a: PlayerApi): ScriptSteps {
  a.note(`2a led the ${(rpOnMe(a)?.id ?? 0) * 6}s to the platform`);
  for (const spot of TO_PLATFORM) {
    yield* a.walkTo(spot);
  }
  yield* a.waitUntilTime(ONTO_COLUMN_AT);
  yield* a.walkTo(PLATFORM);
}

// the main takes the 8th healer from these, or holds its rps on the other, and the 2a takes it otherwise (user)
const MAIN_EIGHTH_TILES = [tile(43, 30), tile(42, 29)];
const MAIN_RP_HOLD = tile(40, 31);
// the main picks by then, on its way from (32,33)
const MAIN_PICKS_BY = 57.0;
// the 2a walks to the launcher once the 8th targets someone, or this many ticks after it spawns (recording 3)
const EIGHTH_WAIT = 2;

/**
 * Bad blue: renders until the main picks its tile by the cannon, then stands by the east launcher with the defender and
 * collector, so healers lured onto them gather at the cannon (user). With the main holding rps west of the 8th's lure
 * tile, it first waits on (36,32) for the 8th healer, which follows it to the launcher. It fires reds during the cape,
 * as in the recordings.
 */
function* standByTheLauncher(a: PlayerApi): ScriptSteps {
  yield* holdRenderSpot(a, () => mainOn(a, [...MAIN_EIGHTH_TILES, MAIN_RP_HOLD]) || a.time >= MAIN_PICKS_BY);
  if (!mainOn(a, MAIN_EIGHTH_TILES)) {
    a.note("2a takes the 8th");
    const eighth = () => a.game.healers.find(({ id }) => id === a.game.healersTotal);
    const taken = () => {
      const healer = eighth();
      return healer !== undefined && (healer.target !== null || a.game.tick >= healer.spawnedOn + EIGHTH_WAIT);
    };
    while (!taken()) {
      yield* stepOnto(a, OUT_OF_THE_WAY);
    }
  }
  yield* toTheLauncherStand(a);
  yield* holdTheStand(a, CAPE_FROM);
  yield* shootDuringCape(a, BAD_BLUE_END);
}
